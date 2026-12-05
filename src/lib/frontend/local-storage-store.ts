/**
 * Subscribes a React `useSyncExternalStore` consumer to localStorage + custom change events.
 */
export function subscribeLocalStorageEvent(
  eventName: string,
  callback: () => void
): () => void {
  window.addEventListener(eventName, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(eventName, callback);
    window.removeEventListener("storage", callback);
  };
}

export function readLocalStorageValue<T>(
  storageKey: string,
  fallback: T,
  validate: (raw: string | null) => raw is T & string
): T {
  try {
    const saved = localStorage.getItem(storageKey);
    if (validate(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage failures in restricted browsing contexts.
  }
  return fallback;
}

export function writeLocalStorageValue(
  storageKey: string,
  eventName: string,
  value: string
): void {
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    // Ignore storage failures in restricted browsing contexts.
  }
  window.dispatchEvent(new Event(eventName));
}
