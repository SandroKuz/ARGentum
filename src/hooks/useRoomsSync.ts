import { useEffect, useRef } from "react";
import { readRooms, replaceAllRooms } from "../lib/rooms";
import { syncRoomsToServer } from "../lib/api";

/**
 * useRoomsSync — app-level singleton that synchronises localStorage rooms with
 * the server whenever the user signs in. This is the lynchpin of the
 * passwordless-auth value-prop: register → your rooms travel with you.
 *
 * Behaviour:
 *  1. On user login (user.id transition null → number) — one POST /api/rooms/sync
 *     with the full local snapshot. Server merges (last-writer-wins by
 *     updatedAt) and returns the union. Local is overwritten with the union,
 *     so a new device picks up rooms saved from another device.
 *  2. While logged-in — debounced opportunistic push whenever the local
 *     `ard-rooms-updated` event fires (any mutation). 2-second debounce so
 *     a burst of clicks (rename + add + add) results in one network call.
 *  3. Auth-loading / signed-out — no-op.
 *
 * Mounted once at <App> so multiple <useRooms> consumers don't fight.
 */
const PUSH_DEBOUNCE_MS = 2000;

interface SyncArgs {
  user: { id: number } | null;
  loading: boolean;
}

export function useRoomsSync({ user, loading }: SyncArgs) {
  const lastSyncedFor = useRef<number | null>(null);
  const pushTimer = useRef<number | null>(null);
  const inFlight = useRef(false);

  // 1) Initial sync on login.
  useEffect(() => {
    if (loading || !user?.id) {
      lastSyncedFor.current = null;
      return;
    }
    if (lastSyncedFor.current === user.id) return; // already done for this session
    lastSyncedFor.current = user.id;

    let cancelled = false;
    (async () => {
      try {
        const local = readRooms();
        const merged = await syncRoomsToServer(local);
        if (cancelled) return;
        // Compare lengths/ids; only overwrite if server returned something
        // different to avoid a needless storage event.
        const local2 = readRooms();
        const same = local2.length === merged.length
          && local2.every((r, i) => r.id === merged[i].id && r.updatedAt === merged[i].updatedAt);
        if (!same) replaceAllRooms(merged);
      } catch {
        // Silent fail — offline or server hiccup. Next mutation triggers retry.
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id, loading]);

  // 2) Debounced opportunistic push on any local mutation.
  useEffect(() => {
    if (!user?.id) return;
    const onUpdate = () => {
      if (pushTimer.current) window.clearTimeout(pushTimer.current);
      pushTimer.current = window.setTimeout(async () => {
        if (inFlight.current) return;
        inFlight.current = true;
        try {
          const local = readRooms();
          if (local.length === 0) return;
          const merged = await syncRoomsToServer(local);
          // Reconcile only if server returned more recent state (e.g. another
          // device pushed something while we were typing).
          const local2 = readRooms();
          if (merged.length > local2.length) replaceAllRooms(merged);
        } catch { /* silent */ }
        finally { inFlight.current = false; }
      }, PUSH_DEBOUNCE_MS);
    };
    window.addEventListener("ard-rooms-updated", onUpdate);
    return () => {
      window.removeEventListener("ard-rooms-updated", onUpdate);
      if (pushTimer.current) { window.clearTimeout(pushTimer.current); pushTimer.current = null; }
    };
  }, [user?.id]);
}
