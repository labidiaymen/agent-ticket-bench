#!/usr/bin/env node
// agent-ticket-bench runner. Node 22 ESM, no dependencies.
// Commands: selftest | run --ticket T --lang L --model M | summary --model M | --all
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const TICKETS = path.join(ROOT, 'tickets');
const RESULTS = path.join(ROOT, 'results');
const LANGS = ['java', 'dotnet', 'node'];
const IS_WIN = process.platform === 'win32';
const COPY_SKIP = new Set(['bin', 'obj', 'target', 'node_modules']);

// ---------- small helpers ----------

function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) o[key] = true;
      else { o[key] = next; i++; }
    } else o._.push(a);
  }
  return o;
}

function quote(a) {
  return /^[\w.:\\/=+-]+$/.test(a) ? a : `"${a.replace(/"/g, '\\"')}"`;
}

function killTree(child) {
  try {
    if (IS_WIN) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGKILL');
  } catch { /* ignore */ }
}

/** Run a command, collect output. Never rejects. shell=true for .cmd files on Windows. */
function exec(cmd, args, { cwd, env, input, timeoutMs = 20 * 60 * 1000, shell = false } = {}) {
  return new Promise((resolve) => {
    let out = '';
    let timedOut = false;
    let child;
    try {
      const useShell = shell && IS_WIN;
      child = spawn(useShell ? quote(cmd) : cmd, useShell ? args.map(quote) : args, {
        cwd, env, shell: useShell, windowsHide: true,
        stdio: [input !== undefined ? 'pipe' : 'ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      resolve({ code: -1, out: `spawn failed: ${e.message}`, timedOut: false });
      return;
    }
    const timer = setTimeout(() => { timedOut = true; killTree(child); }, timeoutMs);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', (e) => { out += `\nspawn error: ${e.message}`; });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? -1, out, timedOut }); });
    if (input !== undefined) { child.stdin.on('error', () => {}); child.stdin.end(input); }
  });
}

function copyProject(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  fs.cpSync(src, dst, { recursive: true, force: true, filter: (s) => !COPY_SKIP.has(path.basename(s)) });
}

function listFiles(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  const res = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) res.push(...listFiles(p, base));
    else res.push(path.relative(base, p));
  }
  return res;
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '');
}
const safe = (s) => String(s).replace(/[^\w.-]+/g, '_');

// ---------- tool environment ----------

/** True when dir looks like a JDK of major version 21 or newer (reads its "release" file). */
function jdk21(dir) {
  try {
    const m = fs.readFileSync(path.join(dir, 'release'), 'utf8').match(/JAVA_VERSION="(\d+)/);
    return !!m && Number(m[1]) >= 21;
  } catch { return false; }
}

function toolEnv(lang) {
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'PATH';
  if (lang === 'java') {
    const jdk = jdk21(process.env.JAVA_HOME) ? process.env.JAVA_HOME : 'E:\\tools\\jdk-21.0.13.1+2';
    const mvn = process.env.MAVEN_HOME || 'E:\\tools\\apache-maven-3.9.9';
    env.JAVA_HOME = jdk;
    env[pathKey] = [path.join(jdk, 'bin'), path.join(mvn, 'bin'), env[pathKey] || ''].join(path.delimiter);
  }
  if (lang === 'dotnet') {
    env.DOTNET_CLI_TELEMETRY_OPTOUT = '1';
    env.DOTNET_NOLOGO = '1';
    env.DOTNET_SKIP_FIRST_TIME_EXPERIENCE = '1';
  }
  return env;
}

// ---------- test runners ----------

function declaredCount(lang, dir) {
  const re = { java: /@Test\b/g, dotnet: /\[(Fact|Theory)\b/g, node: /^\s*(test|it)\(/gm }[lang];
  let n = 0;
  for (const f of listFiles(dir)) n += (fs.readFileSync(path.join(dir, f), 'utf8').match(re) || []).length;
  return n;
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}="(\\d+)"`));
  return m ? Number(m[1]) : 0;
}

/**
 * Run the tests of one kind ('existing' or 'hidden') in dir. Returns {passed,total,log}.
 * 'existing' must be run BEFORE hidden tests are copied in.
 */
async function runTests(lang, dir, kind, ticketDir) {
  const env = toolEnv(lang);
  const hiddenFallbackTotal = () => declaredCount(lang, path.join(ticketDir, 'hidden', lang));
  let passed = 0, total = 0, log = '';

  if (lang === 'java') {
    const reports = path.join(dir, 'target', 'surefire-reports');
    fs.rmSync(reports, { recursive: true, force: true });
    const args = ['-B', '-q', 'test'];
    if (kind === 'hidden') args.push('-Dtest=HiddenDiscountsTest', '-Dsurefire.failIfNoSpecifiedTests=false');
    const r = await exec('mvn', args, { cwd: dir, env, shell: true });
    log = r.out;
    if (fs.existsSync(reports)) {
      for (const f of fs.readdirSync(reports).filter((n) => /^TEST-.*\.xml$/.test(n))) {
        const tag = (fs.readFileSync(path.join(reports, f), 'utf8').match(/<testsuite\b[^>]*>/) || [''])[0];
        const t = attr(tag, 'tests');
        total += t;
        passed += Math.max(0, t - attr(tag, 'failures') - attr(tag, 'errors') - attr(tag, 'skipped'));
      }
    }
  } else if (lang === 'dotnet') {
    const resDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-trx-'));
    const args = ['test', path.join('Shop.Tests', 'Shop.Tests.csproj'), '--nologo',
      '--logger', 'trx;LogFileName=r.trx', '--results-directory', resDir];
    if (kind === 'hidden') args.push('--filter', 'FullyQualifiedName~HiddenDiscountsTests');
    const r = await exec('dotnet', args, { cwd: dir, env });
    log = r.out;
    for (const f of fs.readdirSync(resDir).filter((n) => n.endsWith('.trx'))) {
      const xml = fs.readFileSync(path.join(resDir, f), 'utf8');
      for (const m of xml.matchAll(/<UnitTestResult\b[^>]*>/g)) {
        total++;
        if (/outcome="Passed"/.test(m[0])) passed++;
      }
    }
    fs.rmSync(resDir, { recursive: true, force: true });
  } else {
    const testDir = path.join(dir, 'test');
    let files = fs.existsSync(testDir) ? fs.readdirSync(testDir).filter((n) => /\.(test\.)?[mc]?js$/.test(n)) : [];
    files = files.filter((n) => (kind === 'hidden') === (n === 'hidden.test.js'));
    files = files.map((n) => path.join('test', n));
    if (files.length) {
      const r = await exec(process.execPath, ['--test', '--test-reporter=tap', ...files], { cwd: dir, env });
      log = r.out;
      const num = (k) => { const m = r.out.match(new RegExp(`^# ${k} (\\d+)`, 'm')); return m ? Number(m[1]) : null; };
      const t = num('tests'), p = num('pass');
      if (t !== null && p !== null) { total = t; passed = p; }
      else {
        passed = (r.out.match(/^ok \d+/gm) || []).length;
        total = passed + (r.out.match(/^not ok \d+/gm) || []).length;
      }
    }
  }
  if (kind === 'hidden' && total === 0) total = hiddenFallbackTotal(); // build failure: count what should have run
  return { passed, total, log };
}

function addHidden(lang, dir, ticketDir) {
  fs.cpSync(path.join(ticketDir, 'hidden', lang), dir, { recursive: true, force: true });
}

function removeHidden(lang, dir, ticketDir) {
  for (const rel of listFiles(path.join(ticketDir, 'hidden', lang))) fs.rmSync(path.join(dir, rel), { force: true });
  if (lang === 'java') {
    const cls = path.join(dir, 'target', 'test-classes', 'bench');
    if (fs.existsSync(cls)) for (const n of fs.readdirSync(cls)) if (n.startsWith('Hidden')) fs.rmSync(path.join(cls, n), { force: true });
  }
}

// ---------- selftest ----------

async function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-selftest-'));
  let failures = 0;
  const check = (name, ok, detail) => {
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' (' + detail + ')' : ''}`);
    if (!ok) failures++;
  };
  const frac = (r) => `${r.passed}/${r.total}`;

  const ticketIds = fs.readdirSync(TICKETS).filter((n) => fs.existsSync(path.join(TICKETS, n, 'ticket.md'))).sort();
  for (const tid of ticketIds) for (const lang of LANGS) {
    const ticketDir = path.join(TICKETS, tid);
    const dir = path.join(tmp, tid, lang);
    try {
      copyProject(path.join(ticketDir, lang), dir);
      let r = await runTests(lang, dir, 'existing', ticketDir);
      check(`${tid} ${lang}: buggy code, existing tests all pass`, r.total > 0 && r.passed === r.total, frac(r));
      if (!(r.total > 0 && r.passed === r.total)) console.log(r.log.slice(-1500));

      addHidden(lang, dir, ticketDir);
      r = await runTests(lang, dir, 'hidden', ticketDir);
      check(`${tid} ${lang}: buggy code, hidden tests fail`, r.total > 0 && r.passed < r.total, frac(r));
      if (r.total === 0) console.log(r.log.slice(-1500));
      removeHidden(lang, dir, ticketDir);

      fs.cpSync(path.join(ticketDir, 'solution', lang), dir, { recursive: true, force: true });
      const now = new Date(); // copied files keep an old mtime; make build tools see the change
      for (const rel of listFiles(path.join(ticketDir, 'solution', lang))) fs.utimesSync(path.join(dir, rel), now, now);
      r = await runTests(lang, dir, 'existing', ticketDir);
      check(`${tid} ${lang}: solution, existing tests all pass`, r.total > 0 && r.passed === r.total, frac(r));
      if (!(r.total > 0 && r.passed === r.total)) console.log(r.log.slice(-1500));

      addHidden(lang, dir, ticketDir);
      r = await runTests(lang, dir, 'hidden', ticketDir);
      check(`${tid} ${lang}: solution, hidden tests all pass`, r.total > 0 && r.passed === r.total, frac(r));
      if (!(r.total > 0 && r.passed === r.total)) console.log(r.log.slice(-1500));
    } catch (e) {
      check(`${tid} ${lang}: selftest crashed`, false, e.message);
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(failures ? `SELFTEST FAILED (${failures} failing checks)` : 'SELFTEST OK');
  process.exit(failures ? 1 : 0);
}

// ---------- run ----------

async function runTicket(opts) {
  const { ticket, lang, model } = opts;
  if (!ticket || !LANGS.includes(lang) || !model || model === true) {
    console.error('usage: node run.mjs run --ticket T-001 --lang <java|dotnet|node> --model <model>');
    process.exit(2);
  }
  const ticketDir = path.join(TICKETS, ticket);
  const id = `${ticket}-${lang}-${safe(model)}-${stamp()}`;
  const work = path.join(RESULTS, 'work', id);
  const rec = {
    ticket, lang, model, started: new Date().toISOString(), seconds: 0, cost_usd: null,
    existing: { passed: 0, total: 0 }, hidden: { passed: 0, total: 0 }, agent_ok: false, error: null,
  };
  const errors = [];
  const step = async (name, fn) => { try { await fn(); } catch (e) { errors.push(`${name}: ${e.message || e}`); } };

  await step('setup', async () => {
    copyProject(path.join(ticketDir, lang), work);
  });

  await step('agent', async () => {
    const ticketText = fs.readFileSync(path.join(ticketDir, 'ticket.md'), 'utf8');
    const testCmd = { java: 'mvn test', dotnet: 'dotnet test Shop.Tests', node: 'node --test' }[lang];
    const prompt = `${ticketText}\n\n---\nFix the bug described in this ticket in the project in the current folder. ` +
      `Run the existing tests (${testCmd}) before you finish. Do not look outside this folder.`;
    const env = { ...toolEnv(lang) };
    delete env.CLAUDECODE;
    for (const k of Object.keys(env)) if (k.startsWith('CLAUDE_CODE_')) delete env[k];
    const t0 = Date.now();
    // Prompt goes through stdin (same as `claude -p "<prompt>"`, avoids shell quoting of a multi-line prompt).
    const r = await exec('claude', ['-p', '--model', model, '--output-format', 'json',
      '--dangerously-skip-permissions', '--max-turns', '40'],
    { cwd: work, env, input: prompt, timeoutMs: 45 * 60 * 1000, shell: true });
    rec.seconds = Math.round((Date.now() - t0) / 100) / 10;
    fs.mkdirSync(path.join(RESULTS, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(RESULTS, 'logs', `${id}.agent.txt`), r.out);
    let parsed = null;
    try { parsed = JSON.parse(r.out.trim()); } catch {
      const m = r.out.match(/\{[\s\S]*\}\s*$/);
      if (m) { try { parsed = JSON.parse(m[0]); } catch { /* ignore */ } }
    }
    if (Array.isArray(parsed)) parsed = parsed.find((x) => x && x.type === 'result') || parsed.at(-1);
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.total_cost_usd === 'number') rec.cost_usd = parsed.total_cost_usd;
      rec.agent_ok = r.code === 0 && !parsed.is_error && !String(parsed.subtype || '').startsWith('error');
      if (!rec.agent_ok) errors.push(`agent: ${parsed.subtype || 'error'} exit ${r.code}`);
    } else {
      errors.push(`agent: no JSON output (exit ${r.code}${r.timedOut ? ', timed out' : ''}): ${r.out.slice(0, 300)}`);
    }
    if (r.timedOut) errors.push('agent: timed out');
  });

  await step('existing tests', async () => {
    const r = await runTests(lang, work, 'existing', ticketDir);
    rec.existing = { passed: r.passed, total: r.total };
  });

  await step('hidden tests', async () => {
    addHidden(lang, work, ticketDir);
    const r = await runTests(lang, work, 'hidden', ticketDir);
    rec.hidden = { passed: r.passed, total: r.total };
  });

  rec.error = errors.length ? errors.join(' | ') : null;
  fs.mkdirSync(path.join(RESULTS, 'runs'), { recursive: true });
  const file = path.join(RESULTS, 'runs', `${id}.json`);
  fs.writeFileSync(file, JSON.stringify(rec, null, 2) + '\n');
  console.log(`wrote ${file}`);
  console.log(JSON.stringify(rec));
}

// ---------- summary ----------

function summary(opts) {
  const dir = path.join(RESULTS, 'runs');
  const all = opts.all === true;
  const model = typeof opts.model === 'string' ? opts.model : null;
  if (!all && !model) { console.error('usage: node run.mjs summary --model <model> | --all'); process.exit(2); }
  let runs = [];
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
      try { runs.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))); } catch { /* skip bad file */ }
    }
  }
  if (!all) runs = runs.filter((r) => r.model === model);
  if (!runs.length) {
    console.log(all ? 'No runs found in results/runs.' : `No runs found for model "${model}" in results/runs.`);
    return;
  }
  const rows = runs.map((r) => ({
    model: r.model, ticket: r.ticket, lang: r.lang,
    hidden: `${r.hidden?.passed ?? 0}/${r.hidden?.total ?? 0}`,
    existing: `${r.existing?.passed ?? 0}/${r.existing?.total ?? 0}`,
    seconds: Number(r.seconds) || 0, cost: Number(r.cost_usd) || 0, ok: r.agent_ok,
  }));
  const cols = [
    ...(all ? [['model', 'Model', (r) => r.model]] : []),
    ['ticket', 'Ticket', (r) => r.ticket], ['lang', 'Lang', (r) => r.lang],
    ['hidden', 'Hidden', (r) => r.hidden], ['existing', 'Existing', (r) => r.existing],
    ['seconds', 'Seconds', (r) => r.seconds.toFixed(1)], ['cost', 'Cost USD', (r) => r.cost.toFixed(4)],
    ['ok', 'Agent ok', (r) => (r.ok ? 'yes' : 'no')],
  ];
  const widths = cols.map(([, h, f]) => Math.max(h.length, ...rows.map((r) => String(f(r)).length)));
  const line = (cells) => cells.map((c, i) => String(c).padEnd(widths[i])).join('  ').trimEnd();
  console.log(line(cols.map((c) => c[1])));
  console.log(widths.map((w) => '-'.repeat(w)).join('  '));
  for (const r of rows) console.log(line(cols.map(([, , f]) => f(r))));
  const sum = (sel) => runs.reduce((a, r) => a + sel(r), 0);
  console.log(`TOTAL runs=${runs.length}  hidden=${sum((r) => r.hidden?.passed ?? 0)}/${sum((r) => r.hidden?.total ?? 0)}` +
    `  existing=${sum((r) => r.existing?.passed ?? 0)}/${sum((r) => r.existing?.total ?? 0)}` +
    `  seconds=${sum((r) => Number(r.seconds) || 0).toFixed(1)}  cost_usd=${sum((r) => Number(r.cost_usd) || 0).toFixed(4)}`);
}

// ---------- main ----------

const [cmd, ...rest] = process.argv.slice(2);
const opts = parseArgs(rest);
if (cmd === 'selftest') await selftest();
else if (cmd === 'run') await runTicket(opts);
else if (cmd === 'summary') summary(opts);
else {
  console.error('usage:\n  node run.mjs selftest\n  node run.mjs run --ticket T-001 --lang <java|dotnet|node> --model <model>\n  node run.mjs summary --model <model> | --all');
  process.exit(2);
}
