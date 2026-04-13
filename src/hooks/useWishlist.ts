/**
 * useWishlist — wishlist with localStorage + backend sync.
 * - Guest users: localStorage only (fast, offline-capable)
 * - Authenticated users: localStorage is primary; backend syncs on mount and mutations
 */
import { useState, useCallback, useEffect } from "react";
import { useSession } from "./useSession";
import { apiFetch } from "../lib/api";

const KEY = "dsar_wishlist";

function readIds(): number[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); }
  catch { return []; }
}

function writeIds(ids: number[]) {
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /**/ }
}

export function useWishlist() {
  const { user } = useSession();
  const [ids, setIds] = useState<number[]>(readIds);

  // Sync from localStorage on storage events (multi-tab)
  useEffect(() => {
    const onStorage = () => setIds(readIds());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // When user logs in, fetch backend wishlist and merge with localStorage
  useEffect(() => {
    if (!user) return;
    apiFetch<{ items: { id: number }[] }>("/api/wishlist")
      .then(data => {
        const backendIds = data.items.map(i => i.id);
        const merged = Array.from(new Set([...readIds(), ...backendIds]));
        writeIds(merged);
        setIds(merged);
        // Push any local-only ids to backend
        const localOnly = merged.filter(id => !backendIds.includes(id));
        localOnly.forEach(id => {
          apiFetch("/api/wishlist", { method: "POST", body: JSON.stringify({ product_id: id }) }).catch(() => {});
        });
      })
      .catch(() => {});
  }, [user?.id]);

  const toggle = useCallback((id: number) => {
    setIds(prev => {
      const inList = prev.includes(id);
      const next = inList ? prev.filter(x => x !== id) : [...prev, id];
      writeIds(next);
      // Sync to backend if authenticated
      if (user) {
        if (inList) {
          apiFetch(`/api/wishlist/${id}`, { method: "DELETE" }).catch(() => {});
        } else {
          apiFetch("/api/wishlist", { method: "POST", body: JSON.stringify({ product_id: id }) }).catch(() => {});
        }
      }
      return next;
    });
  }, [user]);

  const has = useCallback((id: number) => ids.includes(id), [ids]);

  const clear = useCallback(() => {
    writeIds([]);
    setIds([]);
    if (user) {
      // No bulk-delete endpoint; just clear local state (server items stay until toggle)
    }
  }, [user]);

  return { ids, toggle, has, count: ids.length, clear };
}
