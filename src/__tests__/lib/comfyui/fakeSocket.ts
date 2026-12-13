type Listener = (event: { data?: unknown }) => void;

type Behavior = "open" | "fail" | "hang";

export class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  static behavior: Behavior = "open";

  static reset(behavior: Behavior = "open") {
    FakeWebSocket.instances = [];
    FakeWebSocket.behavior = behavior;
  }

  static get last(): FakeWebSocket {
    return FakeWebSocket.instances[FakeWebSocket.instances.length - 1];
  }

  readonly url: string;
  closed = false;
  private listeners = new Map<string, Set<{ fn: Listener; once: boolean }>>();

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
    if (FakeWebSocket.behavior === "open") queueMicrotask(() => this.emit("open"));
    if (FakeWebSocket.behavior === "fail") queueMicrotask(() => this.emit("error"));
  }

  addEventListener(type: string, fn: Listener, options?: { once?: boolean }) {
    const set = this.listeners.get(type) ?? new Set();
    set.add({ fn, once: options?.once === true });
    this.listeners.set(type, set);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.emit("close");
  }

  emit(type: string, event: { data?: unknown } = {}) {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const entry of [...set]) {
      if (entry.once) set.delete(entry);
      entry.fn(event);
    }
  }

  push(message: unknown) {
    this.emit("message", { data: JSON.stringify(message) });
  }

  get clientId(): string | null {
    return new URL(this.url.replace(/^ws/, "http")).searchParams.get("clientId");
  }
}
