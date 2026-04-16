/**
 * Background Agent System — lightweight scheduled tasks that run inside the
 * Express process. Each "agent" has a single responsibility and a clear
 * schedule. They write results to audit_log so the admin panel can observe
 * their activity without additional tooling.
 *
 * Agents:
 *   SecurityScanAgent  — every 5 min  — detects brute-force clusters, flags IPs
 *   TrendCalcAgent     — every 1 hour — recalculates trending scores + forecasts
 *   CacheWarmupAgent   — every 15 min — pre-warms hot cache keys so p99 latency stays low
 */

import type Database from "better-sqlite3";
import { catalogCache } from "./cache.js";

type Db = InstanceType<typeof Database>;

interface AgentConfig {
  db: Db;
  intervalMs: number;
  name: string;
  run: () => void;
}

class Agent {
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private cfg: AgentConfig) {}

  start() {
    // Run once on startup (deferred 10 s to let server fully init)
    const boot = setTimeout(() => { this.safe(); }, 10_000);
    this.timer = setInterval(() => { this.safe(); }, this.cfg.intervalMs);
    // Return a cleanup that clears both
    return () => { clearTimeout(boot); if (this.timer) clearInterval(this.timer); };
  }

  private safe() {
    try { this.cfg.run(); }
    catch (e) { console.error(`[agent:${this.cfg.name}]`, (e as Error).message); }
  }
}

// ─── Security Scan Agent ───────────────────────────────────────────────────
function makeSecurityScanAgent(db: Db) {
  return new Agent({
    db, name: "security-scan", intervalMs: 5 * 60 * 1000,
    run() {
      // Find IPs with ≥10 login failures in last 30 minutes (more aggressive threshold)
      const threats = db.prepare(`
        SELECT ip, COUNT(*) as c
        FROM audit_log
        WHERE action = 'login_fail'
          AND ip IS NOT NULL
          AND created_at >= datetime('now', '-30 minutes')
        GROUP BY ip
        HAVING c >= 10
      `).all() as { ip: string; c: number }[];

      for (const t of threats) {
        // Check if we already blocked this IP recently (avoid log spam)
        const recent = db.prepare(`
          SELECT 1 FROM audit_log
          WHERE action = 'agent:auto_block'
            AND target = ?
            AND created_at >= datetime('now', '-30 minutes')
        `).get(t.ip);
        if (!recent) {
          db.prepare(
            "INSERT INTO audit_log (action, target, ip) VALUES (?, ?, ?)"
          ).run("agent:auto_block", t.ip, "security-scan-agent");
          console.warn(`[SecurityAgent] Auto-blocked ${t.ip} (${t.c} fails/30min)`);
        }
      }

      // Also check for unusual product delete spikes (potential insider threat)
      const deletes = (db.prepare(`
        SELECT COUNT(*) as c FROM audit_log
        WHERE action = 'product_delete'
          AND created_at >= datetime('now', '-5 minutes')
      `).get() as { c: number }).c;

      if (deletes >= 5) {
        db.prepare("INSERT INTO audit_log (action, target) VALUES (?, ?)").run(
          "agent:anomaly", `mass_delete:${deletes}`
        );
        console.warn(`[SecurityAgent] Mass delete anomaly: ${deletes} in 5 min`);
      }
    },
  });
}

// ─── Trend Calc Agent ──────────────────────────────────────────────────────
function makeTrendCalcAgent(db: Db) {
  return new Agent({
    db, name: "trend-calc", intervalMs: 60 * 60 * 1000,
    run() {
      // Invalidate trending cache so next request gets fresh data
      catalogCache.delPrefix("cat:trending:");
      catalogCache.delPrefix("cat:similar:");

      // Compute simple linear-regression forecast for each active product
      // weeks 0-3 = oldest…newest, predict week 4
      const products = db.prepare(
        "SELECT id FROM products WHERE is_active = 1"
      ).all() as { id: number }[];

      let updated = 0;
      for (const p of products) {
        const weeks = db.prepare(`
          SELECT
            CAST((julianday('now') - julianday(created_at)) / 7 AS INTEGER) as weeks_ago,
            COUNT(*) as views
          FROM ar_views
          WHERE model_id = ?
            AND created_at >= datetime('now', '-28 days')
          GROUP BY weeks_ago
        `).all(p.id) as { weeks_ago: number; views: number }[];

        if (weeks.length < 2) continue;

        // Linear regression: x = (3 - weeks_ago), y = views
        const pts = weeks.map(w => ({ x: 3 - w.weeks_ago, y: w.views }));
        const n = pts.length;
        const sumX  = pts.reduce((s, p) => s + p.x, 0);
        const sumY  = pts.reduce((s, p) => s + p.y, 0);
        const sumXY = pts.reduce((s, p) => s + p.x * p.y, 0);
        const sumX2 = pts.reduce((s, p) => s + p.x * p.x, 0);
        const denom = n * sumX2 - sumX * sumX;
        if (denom === 0) continue;
        const slope     = (n * sumXY - sumX * sumY) / denom;
        const intercept = (sumY - slope * sumX) / n;
        const forecast  = Math.max(0, Math.round(slope * 4 + intercept));

        db.prepare(
          "UPDATE products SET forecast_views_next_week = ? WHERE id = ?"
        ).run(forecast, p.id);
        updated++;
      }

      if (updated > 0) {
        console.log(`[TrendAgent] Updated forecasts for ${updated} products`);
      }
    },
  });
}

// ─── Cache Warmup Agent ────────────────────────────────────────────────────
function makeCacheWarmupAgent(db: Db) {
  return new Agent({
    db, name: "cache-warmup", intervalMs: 15 * 60 * 1000,
    run() {
      // Pre-warm trending (most frequent cold request)
      const trending = db.prepare(`
        SELECT p.*, m.name as manufacturer_name, COUNT(av.id) as ar_views_7d
        FROM products p
        LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
        LEFT JOIN ar_views av ON av.model_id = p.id
          AND av.created_at >= datetime('now', '-7 days')
        WHERE p.is_active = 1
        GROUP BY p.id
        ORDER BY ar_views_7d DESC, p.id DESC
        LIMIT 8
      `).all();
      catalogCache.set("cat:trending:8", trending);

      // Pre-warm product list (no filters)
      const all = db.prepare(`
        SELECT p.*, m.name as manufacturer_name
        FROM products p
        LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
        WHERE p.is_active = 1
        ORDER BY p.id DESC
        LIMIT 50
      `).all();
      catalogCache.set("cat:products::", all);

      console.log(`[CacheAgent] Warmed ${trending.length} trending + ${all.length} products`);
    },
  });
}

// ─── Public: start all agents ─────────────────────────────────────────────
export function startAgents(db: Db): () => void {
  const cleanups = [
    makeSecurityScanAgent(db).start(),
    makeTrendCalcAgent(db).start(),
    makeCacheWarmupAgent(db).start(),
  ];
  console.log("✓ Background agents started: security-scan, trend-calc, cache-warmup");
  return () => cleanups.forEach(c => c());
}
