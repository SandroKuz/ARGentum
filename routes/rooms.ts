/**
 * Saved rooms — server-side sync.
 *
 * Why this exists: «сохранённые комнаты» жили в localStorage (PR #90). После
 * того как заработал passwordless-логин (#99/#101), регистрация имеет смысл
 * только если она ПЕРЕНОСИТ комнаты между устройствами. Это лynchpin
 * value-prop'а аутентификации.
 *
 * Endpoints:
 *   GET  /api/rooms          — все комнаты пользователя (для pull на новом устройстве)
 *   POST /api/rooms/sync     — bulk-merge: клиент шлёт всю свою local-копию,
 *                              сервер делает union с server-state по id
 *                              (last-writer-wins по updated_at), возвращает
 *                              merged state. Клиент пишет ответ обратно в localStorage.
 *
 * Deletes — Phase 2: пока не пропагируются между устройствами (deletion на
 * device A не вычистит её на device B). Pareto: deletes — 5% операций, и
 * cross-device пользователь увидит «удалённое снова появилось» только в edge-case.
 * Tombstones добавятся когда кто-то пожалуется.
 */
import { Router } from "express";
import { z } from "zod";
import type { RouteDeps, AuthRequest } from "./_types.js";
import { validate } from "../lib/validate.js";

const ROOM_ID_RE   = /^[a-zA-Z0-9_-]{1,64}$/;        // crypto.randomUUID() or fallback "r-…"
const NAME_MAX     = 96;
const ITEMS_MAX    = 200;                            // safety ceiling per room
const ROOMS_MAX    = 100;                            // per user

const roomSchema = z.object({
  id:         z.string().regex(ROOM_ID_RE, "Invalid room id"),
  name:       z.string().trim().min(1).max(NAME_MAX),
  createdAt:  z.number().int().nonnegative(),
  updatedAt:  z.number().int().nonnegative().optional(),
  productIds: z.array(z.number().int().positive()).max(ITEMS_MAX),
});

const syncSchema = z.object({
  rooms: z.array(roomSchema).max(ROOMS_MAX),
});

type RoomDto = z.infer<typeof roomSchema>;

interface RoomRow {
  id: string; name: string; created_at: string;
  updated_at: string; product_ids_json: string;
}

function rowToDto(r: RoomRow): RoomDto {
  let ids: number[] = [];
  try {
    const parsed = JSON.parse(r.product_ids_json);
    if (Array.isArray(parsed)) ids = parsed.filter((x): x is number => Number.isInteger(x) && x > 0).slice(0, ITEMS_MAX);
  } catch { /* corrupt row → empty list */ }
  return {
    id: r.id,
    name: r.name,
    createdAt: Date.parse(r.created_at) || 0,
    updatedAt: Date.parse(r.updated_at) || 0,
    productIds: ids,
  };
}

export function roomsRouter({ db, authenticate }: RouteDeps) {
  const router = Router();

  const stmts = {
    listByUser: db.prepare(`
      SELECT id, name, created_at, updated_at, product_ids_json
      FROM saved_rooms WHERE user_id = ? ORDER BY updated_at DESC
    `),
    getByIdAndUser: db.prepare(`
      SELECT id, name, created_at, updated_at, product_ids_json, user_id
      FROM saved_rooms WHERE id = ? AND user_id = ?
    `),
    insert: db.prepare(`
      INSERT INTO saved_rooms (id, user_id, name, created_at, updated_at, product_ids_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `),
    update: db.prepare(`
      UPDATE saved_rooms SET name = ?, updated_at = ?, product_ids_json = ?
      WHERE id = ? AND user_id = ?
    `),
    countByUser: db.prepare(`SELECT COUNT(*) AS c FROM saved_rooms WHERE user_id = ?`),
  };

  // GET /api/rooms — pull server state (used by client on first hydrate of
  // a logged-in session before merge).
  router.get("/", authenticate, (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const rows = stmts.listByUser.all(userId) as RoomRow[];
    res.json({ rooms: rows.map(rowToDto) });
  });

  // POST /api/rooms/sync — bulk merge. Body: { rooms: [SavedRoom...] }
  // Server union'ит по id, побеждает строка с большим updated_at. Возвращает
  // итоговое состояние — клиент пишет его поверх своего localStorage.
  router.post("/sync", authenticate, validate(syncSchema), (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const incoming = (req.body as { rooms: RoomDto[] }).rooms;

    // Per-user ceiling — refuse a malicious or runaway payload that would
    // explode the table. Server-side count too because clients can lie.
    const serverCount = (stmts.countByUser.get(userId) as { c: number }).c;
    const incomingUnique = new Set(incoming.map(r => r.id));
    if (serverCount + incomingUnique.size > ROOMS_MAX * 2) {
      return res.status(413).json({ error: "Слишком много комнат" });
    }

    const now = new Date().toISOString();

    const tx = db.transaction((rooms: RoomDto[]) => {
      for (const r of rooms) {
        const existing = stmts.getByIdAndUser.get(r.id, userId) as RoomRow | undefined;
        const incomingUpdated = r.updatedAt ? new Date(r.updatedAt).toISOString() : now;
        const createdAt = new Date(r.createdAt).toISOString();
        const idsJson = JSON.stringify(r.productIds);

        if (!existing) {
          stmts.insert.run(r.id, userId, r.name, createdAt, incomingUpdated, idsJson);
        } else if (Date.parse(existing.updated_at) <= Date.parse(incomingUpdated)) {
          stmts.update.run(r.name, incomingUpdated, idsJson, r.id, userId);
        }
        // else: server row is newer → keep it untouched (last-writer-wins).
      }
    });
    tx(incoming);

    const merged = (stmts.listByUser.all(userId) as RoomRow[]).map(rowToDto);
    res.json({ rooms: merged });
  });

  return router;
}
