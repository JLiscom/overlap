// localStorage/sessionStorage wrapper. Namespace `overlap.*` by default;
// renaming the namespace wipes old data (documented in README).

export function createLocalStorage({ win, namespace = 'overlap' }) {
  const fullKey = (key) => `${namespace}.${key}`;

  function read(store, key, fallback) {
    try {
      const raw = store.getItem(fullKey(key));
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function write(store, key, value) {
    store.setItem(fullKey(key), JSON.stringify(value));
  }

  return {
    namespace,
    get(key, fallback = null) {
      return read(win.localStorage, key, fallback);
    },
    set(key, value) {
      write(win.localStorage, key, value);
    },
    remove(key) {
      win.localStorage.removeItem(fullKey(key));
    },
    getSession(key, fallback = null) {
      return read(win.sessionStorage, key, fallback);
    },
    setSession(key, value) {
      write(win.sessionStorage, key, value);
    },
    removeSession(key) {
      win.sessionStorage.removeItem(fullKey(key));
    },
    // Wipe everything in the namespace (used by "Clear all data").
    clear() {
      const prefixes = [];
      for (let i = win.localStorage.length - 1; i >= 0; i--) {
        const k = win.localStorage.key(i);
        if (k && k.startsWith(`${namespace}.`)) prefixes.push(['local', k]);
      }
      for (let i = win.sessionStorage.length - 1; i >= 0; i--) {
        const k = win.sessionStorage.key(i);
        if (k && k.startsWith(`${namespace}.`)) prefixes.push(['session', k]);
      }
      for (const [where, k] of prefixes) {
        (where === 'local' ? win.localStorage : win.sessionStorage).removeItem(k);
      }
    },
  };
}