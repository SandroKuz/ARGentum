/**
 * Shared localStorage helpers — avoids try/catch duplication across hooks.
 */

export function getStorageJSON<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    return item !== null ? (JSON.parse(item) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function setStorageJSON(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /**/ }
}

export function getStorageString(key: string, fallback = ""): string {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

export function setStorageString(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /**/ }
}
