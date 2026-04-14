/**
 * useArHistory — saves AR screenshots to localStorage (offline-first),
 * syncs to /api/ar-history when authenticated.
 * Max 50 entries; old ones pruned automatically.
 */
import { useState, useEffect, useCallback } from "react";
import { useSession } from "./useSession";
import { apiFetch } from "../lib/api";
import { getStorageJSON, setStorageJSON } from "../lib/storage";

const KEY = "dsar_ar_history";
const MAX = 50;

export interface ArSnapshot {
  id: string;
  productId: number;
  productName: string;
  thumbnail: string; // data-URL (jpeg)
  savedAt: number;
  synced: boolean;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function useArHistory() {
  const { user } = useSession();
  const [history, setHistory] = useState<ArSnapshot[]>([]);

  useEffect(() => {
    setHistory(getStorageJSON<ArSnapshot[]>(KEY, []));
  }, []);

  const save = useCallback(async (productId: number, productName: string, imageBlob: Blob) => {
    const thumbnail = await blobToDataUrl(imageBlob);
    const snapshot: ArSnapshot = {
      id: crypto.randomUUID(),
      productId,
      productName,
      thumbnail,
      savedAt: Date.now(),
      synced: false,
    };

    setHistory(prev => {
      const next = [snapshot, ...prev].slice(0, MAX);
      setStorageJSON(KEY, next);
      return next;
    });

    if (user) {
      apiFetch("/api/ar-history", {
        method: "POST",
        body: JSON.stringify({ id: snapshot.id, product_id: productId, thumbnail }),
      }).catch(() => {});
    }
  }, [user]);

  const remove = useCallback((id: string) => {
    setHistory(prev => {
      const next = prev.filter(s => s.id !== id);
      setStorageJSON(KEY, next);
      return next;
    });
  }, []);

  return { history, save, remove };
}
