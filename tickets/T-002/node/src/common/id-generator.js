/** Produces readable, sequential identifiers such as ORD-0001, one sequence per prefix. */
export class IdGenerator {
  #sequences = new Map();

  next(prefix) {
    const value = (this.#sequences.get(prefix) ?? 0) + 1;
    this.#sequences.set(prefix, value);
    return `${prefix}-${String(value).padStart(4, '0')}`;
  }
}
