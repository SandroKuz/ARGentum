/**
 * useWishlist — wishlist with localStorage + backend sync.
 * - Guest users: localStorage only (fast, offline-capable)
 * - Authenticated users: localStorage is primary; backend syncs on mount and mutations
 */
import { useState, useCallback, useEffect } from "react";
import { useSession } from "./useSession";
import { apiFetch } from "../lib/api";
import { getStorageJSON, setStorageJSON } from "../lib/storage";

const KEY = "dsar_wishlist";

export function useWishlist() {
  const { user } = useSession();
  const [ids, setIds] = useState<number[]>(() => getStorageJSON<number[]>(KEY, []));

  // Sync from localStorage on storage events (multi-tab)
  useEffect(() => {
    const onStorage = () => setIds(getStorageJSON<number[]>(KEY, []));
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // On login: fetch backend wishlist and merge with localStorage
  useEffect(() => {
    if (!user) return;
    apiFetch<{ items: { id: number }[] }>("/api/wishlist")
      .then(data => {
        const backendIds = data.items.map(i => i.id);
        const merged = Array.from(new Set([...getStorageJSON<number[]>(KEY, []), ...backendIds]));
        setStorageJSON(KEY, merged);
        setIds(merged);
        // Push local-only ids to backend
        merged
          .filter(id => !backendIds.includes(id))
          .forEach(id => {
            apiFetch("/api/wishlist", { method: "POST", body: JSON.stringify({ product_id: id }) }).catch(() => {});
          });
      })
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const toggle = useCallback((id: number) => {
    setIds(prev => {
      const inList = prev.includes(id);
      const next = inList ? prev.filter(x => x !== id) : [...prev, id];
      setStorageJSON(KEY, next);
      if (user) {
        const opts = inList
          ? { method: "DELETE" as const }
          : { method: "POST" as const, body: JSON.stringify({ product_id: id }) };
        apiFetch(inList ? `/api/wishlist/${id}` : "/api/wishlist", opts).catch(() => {});
      }
      return next;
    });
  }, [user]);

  const has = useCallback((id: number) => ids.includes(id), [ids]);
  const clear = useCallback(() => { setStorageJSON(KEY, []); setIds([]); }, []);

  // Удаляет из wishlist id, которых больше нет в каталоге (товар удалён
  // продавцом/админом). Иначе бейдж «1» висит вечно над пустой доской.
  // Вызывать ТОЛЬКО после успешной полной загрузки списка товаров.
  const reconcile = useCallback((validIds: number[]) => {
    const valid = new Set(validIds);
    setIds(prev => {
      const next = prev.filter(id => valid.has(id));
      if (next.length === prev.length) return prev; // нечего чистить
      setStorageJSON(KEY, next);
      // подчищаем и бэкенд для расхождений (best-effort)
      if (user) {
        prev.filter(id => !valid.has(id)).forEach(id => {
          apiFetch(`/api/wishlist/${id}`, { method: "DELETE" }).catch(() => {});
        });
      }
      return next;
    });
  }, [user]);

  return { ids, toggle, has, count: ids.length, clear, reconcile };
}
