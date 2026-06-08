/**
 * rooms.ts — buyer-side "saved rooms" storage layer.
 *
 * Master-Prompt 2 (Совет / Pinterest + IKEA Kreativ pattern): "Сохранённые
 * комнаты — после AR-примерки kept снапшот «диван + лампа + дверь = моя
 * гостиная»."
 *
 * Storage decision: localStorage, not the backend. Three reasons:
 *   1. Founder rule: buyer never sees signup. A server-backed rooms list
 *      would force account-or-lose-data UX.
 *   2. Mirrors every other buyer-side artefact we keep (tried-categories,
 *      seen-badges, AR-history, wishlist for guests). Same primitive.
 *   3. Ships in one PR with zero DB migration risk to the AR engine.
 *
 * Sync to the server is a Phase 2 concern — when the same buyer logs in we
 * push the local rooms up via /api/rooms. Today: device-bound. Acceptable
 * for an MVP where the typical journey is a single 40-minute session.
 */
const LS_KEY = "ard_saved_rooms_v1";

export interface SavedRoom {
  id:        string;     // crypto.randomUUID()
  name:      string;     // buyer-chosen or auto "Моя гостиная"
  createdAt: number;     // Date.now()
  /** Last local mutation timestamp — required for server-side merge
      conflict resolution (last-writer-wins). Older clients without this
      field are upgraded transparently to createdAt on read. */
  updatedAt: number;
  /** Product ids placed in this room, most-recent-first.
      Order = visual stacking in the cover collage. */
  productIds: number[];
}

function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  // Fallback for browsers without crypto.randomUUID (rare on modern Android).
  return `r-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function safeRead(): SavedRoom[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((r: unknown): r is Partial<SavedRoom> =>
        !!r && typeof r === "object"
          && typeof (r as SavedRoom).id === "string"
          && typeof (r as SavedRoom).name === "string"
          && Array.isArray((r as SavedRoom).productIds),
      )
      .map((r): SavedRoom => ({
        id: r.id as string,
        name: r.name as string,
        createdAt: typeof r.createdAt === "number" ? r.createdAt : 0,
        // Legacy rows pre-sync had no updatedAt — seed from createdAt so the
        // server picks the local copy on first sync (it'll be "new" to server).
        updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : (r.createdAt as number ?? 0),
        productIds: (r.productIds as number[]).filter(x => Number.isInteger(x) && x > 0),
      }));
  } catch { return []; }
}

function safeWrite(rooms: SavedRoom[]): void {
  try { localStorage.setItem(LS_KEY, JSON.stringify(rooms)); } catch { /* quota */ }
  // Notify hooks in other tabs / other components — storage event fires only
  // across tabs, so we dispatch a synthetic for in-tab listeners too.
  try { window.dispatchEvent(new CustomEvent("ard-rooms-updated")); } catch { /* SSR */ }
}

export function readRooms(): SavedRoom[] {
  return safeRead();
}

export function createRoom(name: string): SavedRoom {
  const trimmed = name.trim() || "Моя комната";
  const rooms = safeRead();
  const now = Date.now();
  const room: SavedRoom = { id: uid(), name: trimmed, createdAt: now, updatedAt: now, productIds: [] };
  rooms.unshift(room);
  safeWrite(rooms);
  return room;
}

export function renameRoom(id: string, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  const rooms = safeRead();
  const r = rooms.find(x => x.id === id);
  if (!r) return;
  r.name = trimmed;
  r.updatedAt = Date.now();
  safeWrite(rooms);
}

export function deleteRoom(id: string): void {
  safeWrite(safeRead().filter(r => r.id !== id));
}

/** Add a product; if already present, move it to the front (latest). */
export function addProductToRoom(roomId: string, productId: number): void {
  const rooms = safeRead();
  const r = rooms.find(x => x.id === roomId);
  if (!r) return;
  r.productIds = [productId, ...r.productIds.filter(id => id !== productId)];
  r.updatedAt = Date.now();
  safeWrite(rooms);
}

export function removeProductFromRoom(roomId: string, productId: number): void {
  const rooms = safeRead();
  const r = rooms.find(x => x.id === roomId);
  if (!r) return;
  r.productIds = r.productIds.filter(id => id !== productId);
  r.updatedAt = Date.now();
  safeWrite(rooms);
}

/** Has this product been saved to any room? Used for the post-AR "saved"
    affordance on the Save button. */
export function isProductInAnyRoom(productId: number): boolean {
  return safeRead().some(r => r.productIds.includes(productId));
}

/**
 * Replace localStorage with a server-provided snapshot — used after a sync
 * call so what's on disk matches what's on the server. Triggers the same
 * `ard-rooms-updated` event as a mutation, so all hooks rerender.
 */
export function replaceAllRooms(rooms: SavedRoom[]): void {
  safeWrite(rooms);
}
