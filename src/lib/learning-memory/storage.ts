import { bytes, MAX_STORAGE_BYTES, memoryEvent, topicKey } from "./contract";
import { decodeMemory, emptyMemory, recordEvent, type Memory } from "./model";

export const STORAGE_KEY = "padhai.learning-memory";
const CHANGED = "padhai-learning-memory-changed";
type Snapshot = ReturnType<typeof decodeMemory> & { unavailable?: boolean };

export interface MemoryStorage {
  read: () => string | null;
  write: (value: string) => void;
  remove: () => void;
  exclusive: <T>(operation: () => T) => Promise<T>;
  changed: () => void;
}

export function memoryStore(adapter: MemoryStorage) {
  function read(): Snapshot {
    try { return decodeMemory(adapter.read()); }
    catch { return { unavailable: true }; }
  }
  async function update(change: (current: Memory | undefined) => Memory | null | undefined, recover = false) {
    return adapter.exclusive(() => {
      const current = read();
      if (current.unavailable || (current.issue && !recover)) throw new Error("Learning memory could not be read.");
      const next = change(current.memory);
      if (next === current.memory || next === undefined) return;
      if (next === null) adapter.remove();
      else {
        const raw = JSON.stringify(next);
        if (bytes(raw) > MAX_STORAGE_BYTES) throw new Error("Learning memory is full.");
        adapter.write(raw);
      }
      adapter.changed();
    });
  }
  return {
    read, update,
    async remember(ticket: string, value: unknown) {
      const event = memoryEvent.safeParse(value);
      if (event.success) await update((current) => current && recordEvent(current, ticket, event.data, Date.now()));
    },
    consent(enabled: boolean) {
      return update((current) => current?.enabled === enabled ? current
        : { ...(current ?? emptyMemory(crypto.randomUUID())), enabled, generation: crypto.randomUUID() });
    },
    enableForNewLearner() {
      return update((current) => current ?? emptyMemory(crypto.randomUUID(), true));
    },
    clearAndPause() {
      return update(() => emptyMemory(crypto.randomUUID(), false), true);
    },
    clear() { return update(() => null, true); },
    deleteTopic(generation: string, key: string) {
      return update((current) => {
        if (current?.generation !== generation || !current.topics.some(({ label }) => topicKey(label) === key)) {
          throw new Error("The saved topic changed.");
        }
        return { ...current, generation: crypto.randomUUID(), topics: current.topics.filter(({ label }) => topicKey(label) !== key) };
      });
    },
  };
}

export const browserMemory = memoryStore({
  read: () => {
    if (!navigator.locks?.request || !crypto.randomUUID) throw new Error("Safe browser storage is unavailable.");
    return localStorage.getItem(STORAGE_KEY);
  },
  write: (value) => localStorage.setItem(STORAGE_KEY, value),
  remove: () => localStorage.removeItem(STORAGE_KEY),
  exclusive: (operation) => navigator.locks.request(STORAGE_KEY, operation),
  changed: () => window.dispatchEvent(new Event(CHANGED)),
});

export function subscribeMemory(listener: () => void) {
  const external = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", external);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener("storage", external);
    window.removeEventListener(CHANGED, listener);
  };
}

export function rememberInBrowser(ticket: string, event: unknown, onFailure?: () => void) {
  if (event) void browserMemory.remember(ticket, event).catch(() => {
    window.dispatchEvent(new Event(CHANGED));
    onFailure?.();
  });
}

// Serialize the consent check and request dispatch with tab mutations. Release
// the lock immediately after dispatch; the response must never hold it open.
export function dispatchWithMemory<T>(signal: AbortSignal, send: (saved?: Memory) => Promise<T>): Promise<T> {
  const dispatch = async (saved?: Memory) => {
    signal.throwIfAborted();
    return send(saved);
  };
  if (!browserMemory.read().memory?.enabled) return dispatch();
  return new Promise<T>((resolve, reject) => {
    const fallback = () => { void dispatch().then(resolve, reject); };
    try {
      void navigator.locks.request(STORAGE_KEY, { signal }, () => {
        const current = browserMemory.read().memory;
        void dispatch(current?.enabled ? current : undefined).then(resolve, reject);
      }).catch(fallback);
    } catch {
      fallback();
    }
  });
}
