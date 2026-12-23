/** Keeps every published event in order. Used by tests and by the audit log. */
export class EventRecorder {
  #recorded = [];

  static attachedTo(bus) {
    const recorder = new EventRecorder();
    bus.subscribe((event) => recorder.record(event));
    return recorder;
  }

  record(event) {
    this.#recorded.push(event);
  }

  all() {
    return [...this.#recorded];
  }

  ofType(type) {
    return this.#recorded.filter((event) => event.type === type);
  }

  types() {
    return this.#recorded.map((event) => event.type);
  }

  clear() {
    this.#recorded = [];
  }
}
