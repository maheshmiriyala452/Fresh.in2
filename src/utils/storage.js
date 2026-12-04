/**
 * Lightweight cross-platform storage helper.
 * Uses browser localStorage on Web when available and falls back cleanly in native/test runtimes.
 */

const memoryFallback = new Map();

function getLocalStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage privacy restrictions
  }
  return null;
}

export const storage = {
  getItem: (key) => {
    const ls = getLocalStorage();
    if (ls) {
      try {
        return ls.getItem(key);
      } catch {
        return memoryFallback.get(key) ?? null;
      }
    }
    return memoryFallback.get(key) ?? null;
  },

  setItem: (key, value) => {
    const strVal = String(value);
    memoryFallback.set(key, strVal);
    const ls = getLocalStorage();
    if (ls) {
      try {
        ls.setItem(key, strVal);
      } catch {
        // Ignore quota / private browsing errors
      }
    }
  },

  removeItem: (key) => {
    memoryFallback.delete(key);
    const ls = getLocalStorage();
    if (ls) {
      try {
        ls.removeItem(key);
      } catch {
        // Ignore storage errors
      }
    }
  },
};

export const STORAGE_KEYS = {
  THEME_MODE: 'freshin_theme_mode_v1',
  SESSION_TOKEN: 'freshin_customer_token_v1',
};

export default storage;
