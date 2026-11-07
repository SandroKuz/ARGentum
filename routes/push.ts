/**
 * Push notifications route.
 *
 * POST /api/push/subscribe    — save subscription (authenticated)
 * DELETE /api/push/subscribe  — remove subscription
 * POST /api/push/test         — send test notification (admin only)
 *
 * Server-side triggers (called from other routes):
 *   pushToUser(db, userId, payload)    — notify specific user
 *   pushToSellers(db, payload)         — notify all sellers
 *   broadcastPush(db, payload)         — notify all subscribers
 *
 * VAPID env vars required:
 *   VAPID_PUBLIC_KEY   — BPuMvy9RTLCbBRA0tsbt-... (public, sent to browser)
 *   VAPID_PRIVATE_KEY  — 5GjXlS1OD9stwy...       (secret, server only)
 *   VAPID_EMAIL        — mailto:admin@ardesign.by
 */
import { Router } from "express";
import webpush from "web-push";
import type { RouteDeps, AuthRequest } from "./_types.js";
import type { Response } from "express";
import { validate } from "../lib/validate.js";
import { z } from "zod";

// ── VAPID config ────────────────────────────────────────────────────────────
// These are the default dev keys — override via env vars in production.
const VAPID_PUBLIC_KEY  = process.env.VAPID_PUBLIC_KEY  || "BPuMvy9RTLCbBRA0tsbt-65llLF4EMtipy6Sadwdny4f5pnQUAssdhfpuXwH31EJXF206YY86nbNUCquMdTw72E";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "5GjXlS1OD9stwygWLAJd8coqqYHuOz5svSCk3iob6d8";
const VAPID_EMAIL       = process.env.VAPID_EMAIL       || "mailto:admin@ardesign.by";

webpush.setVapidDetails(VAPID_EMAIL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

// Zod schema for push subscription
const subscriptionSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(256),
    auth:   z.string().min(1).max(64),
  }),
});

// ── DB table helper (lazily ensures push_subscriptions table exists) ────────
function ensureTable(db: import("better-sqlite3").Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
      endpoint   TEXT UNIQUE NOT NULL,
      p256dh     TEXT NOT NULL,
      auth       TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id);
  `);
}

// ── Shared push helper ───────────────────────────────────────────────────────
export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  tag?: string;
}

async function sendToEndpoint(
  db: import("better-sqlite3").Database,
  sub: { id: number; endpoint: string; p256dh: string; auth: string },
  payload: PushPayload,
): Promise<void> {
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify({ ...payload, icon: payload.icon || "/icons/icon-192.png" }),
      { TTL: 86400 }, // 24h delivery window
    );
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode;
    // 404/410 = subscription expired/unsubscribed — clean up
    if (status === 404 || status === 410) {
      db.prepare("DELETE FROM push_subscriptions WHERE id = ?").run(sub.id);
    }
  }
}

export async function pushToUser(
  db: import("better-sqlite3").Database,
  userId: number,
  payload: PushPayload,
): Promise<void> {
  const subs = db.prepare(
    "SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?"
  ).all(userId) as Array<{ id: number; endpoint: string; p256dh: string; auth: string }>;
  await Promise.all(subs.map(s => sendToEndpoint(db, s, payload)));
}

export async function pushToSellers(
  db: import("better-sqlite3").Database,
  payload: PushPayload,
): Promise<void> {
  const subs = db.prepare(`
    SELECT ps.id, ps.endpoint, ps.p256dh, ps.auth
    FROM push_subscriptions ps JOIN users u ON u.id = ps.user_id
    WHERE u.role IN ('seller','admin')
  `).all() as Array<{ id: number; endpoint: string; p256dh: string; auth: string }>;
  await Promise.all(subs.map(s => sendToEndpoint(db, s, payload)));
}

export async function broadcastPush(
  db: import("better-sqlite3").Database,
  payload: PushPayload,
): Promise<void> {
  const subs = db.prepare(
    "SELECT id, endpoint, p256dh, auth FROM push_subscriptions"
  ).all() as Array<{ id: number; endpoint: string; p256dh: string; auth: string }>;
  await Promise.all(subs.map(s => sendToEndpoint(db, s, payload)));
}

// ── Router factory ───────────────────────────────────────────────────────────
export function pushRouter({ db, authenticate, requirePermission }: RouteDeps) {
  ensureTable(db);
  const router = Router();

  /** GET /api/push/vapid-public-key — browser needs this to subscribe */
  router.get("/vapid-public-key", (_req, res) => {
    res.json({ key: VAPID_PUBLIC_KEY });
  });

  /** POST /api/push/subscribe */
  router.post("/subscribe", authenticate, validate(subscriptionSchema), async (req: AuthRequest, res: Response) => {
    const { endpoint, keys } = req.body as z.infer<typeof subscriptionSchema>;
    const userId = req.user!.id;

    db.prepare(`
      INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth
    `).run(userId, endpoint, keys.p256dh, keys.auth);

    // Send a welcome notification
    await sendToEndpoint(db,
      { id: 0, endpoint, p256dh: keys.p256dh, auth: keys.auth },
      { title: "ARdesign: уведомления включены", body: "Вы будете получать уведомления о новых товарах и AR просмотрах.", url: "/" }
    );

    res.json({ ok: true });
  });

  /** DELETE /api/push/subscribe */
  router.delete("/subscribe", authenticate, async (req: AuthRequest, res: Response) => {
    const { endpoint } = req.body as { endpoint?: string };
    if (!endpoint) return res.status(400).json({ error: "endpoint required" });
    db.prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?")
      .run(req.user!.id, endpoint);
    res.json({ ok: true });
  });

  /** POST /api/push/test — admin: send test to yourself */
  router.post("/test", authenticate, requirePermission("security"), async (req: AuthRequest, res: Response) => {
    await pushToUser(db, req.user!.id, {
      title: "ARdesign тест",
      body: "Push уведомления работают корректно.",
      url: "/dashboard",
    });
    res.json({ ok: true });
  });

  return router;
}
