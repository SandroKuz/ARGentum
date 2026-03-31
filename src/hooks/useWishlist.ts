/**
 * useWishlist — localStorage-based wishlist/favorites.
 * Works for both authenticated and guest users.
 */
import { useState, useCallback, useEffect } from "react";

const KEY = "dsar_wishlist";

function readIds(): number[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); }
  catch { return []; }
}

function writeIds(ids: number[]) {
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /**/ }
}

export function useWishlist() {
  const [ids, setIds] = useState<number[]>(readIds);

  // Sync from storage when hook mounts (multi-tab support)
  useEffect(() => {
    const onStorage = () => setIds(readIds());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = useCallback((id: number) => {
    setIds(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
      writeIds(next);
      return next;
    });
  }, []);

  const has = useCallback((id: number) => ids.includes(id), [ids]);

  const clear = useCallback(() => { writeIds([]); setIds([]); }, []);

  return { ids, toggle, has, count: ids.length, clear };
}
