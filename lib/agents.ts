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
    const boot = setTimeout(() => { this.safe(); }, 10_000);
    this.timer = setInterval(() => { this.safe(); }, this.cfg.intervalMs);
    return () => { clearTimeout(boot); if (this.timer) clearInterval(this.timer); };
  }

  private safe() {
    try { this.cfg.run(); }
    catch (e) { console.error(`[agent:${this.cfg.name}]`, (e as Error).message); }
  }
}

function makeSecurityScanAgent(db: Db) {
  const stmtThreats = db.prepare(`
    SELECT ip, COUNT(*) as c
    FROM audit_log
    WHERE action = 'login_fail' AND ip IS NOT NULL
      AND created_at >= datetime('now', '-30 minutes')
    GROUP BY ip HAVING c >= 10
  `);
  const stmtAlreadyBlocked = db.prepare(`
    SELECT 1 FROM audit_log
    WHERE action = 'agent:auto_block' AND target = ?
      AND created_at >= datetime('now', '-30 minutes')
  `);
  const stmtInsertBlock = db.prepare("INSERT INTO audit_log (action, target, ip) VALUES (?, ?, ?)");
  const stmtDeletes = db.prepare(`
    SELECT COUNT(*) as c FROM audit_log
    WHERE action = 'product_delete' AND created_at >= datetime('now', '-5 minutes')
  `);
  const stmtInsertAnomaly = db.prepare("INSERT INTO audit_log (action, target) VALUES (?, ?)");

  return new Agent({
    db, name: "security-scan", intervalMs: 5 * 60 * 1000,
    run() {
      const threats = stmtThreats.all() as { ip: string; c: number }[];
      db.transaction(() => {
        for (const t of threats) {
          if (!stmtAlreadyBlocked.get(t.ip)) {
            stmtInsertBlock.run("agent:auto_block", t.ip, "security-scan-agent");
            console.warn(`[SecurityAgent] Auto-blocked ${t.ip} (${t.c} fails/30min)`);
          }
        }
      })();

      const deletes = (stmtDeletes.get() as { c: number }).c;
      if (deletes >= 5) {
        stmtInsertAnomaly.run("agent:anomaly", `mass_delete:${deletes}`);
        console.warn(`[SecurityAgent] Mass delete anomaly: ${deletes} in 5 min`);
      }
    },
  });
}

function makeTrendCalcAgent(db: Db) {
  const stmtProducts = db.prepare("SELECT id FROM products WHERE is_active = 1");
  const stmtWeeks = db.prepare(`
    SELECT
      CAST((julianday('now') - julianday(created_at)) / 7 AS INTEGER) as weeks_ago,
      COUNT(*) as views
    FROM ar_views
    WHERE model_id = ? AND created_at >= datetime('now', '-28 days')
    GROUP BY weeks_ago
  `);
  const stmtUpdate = db.prepare("UPDATE products SET forecast_views_next_week = ? WHERE id = ?");

  return new Agent({
    db, name: "trend-calc", intervalMs: 60 * 60 * 1000,
    run() {
      catalogCache.delPrefix("cat:trending:");
      catalogCache.delPrefix("cat:similar:");

      const products = stmtProducts.all() as { id: number }[];
      let updated = 0;
      for (const p of products) {
        const weeks = stmtWeeks.all(p.id) as { weeks_ago: number; views: number }[];
        if (weeks.length < 2) continue;

        // x = weeks from oldest (0) to newest (3), predict x=4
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
        stmtUpdate.run(Math.max(0, Math.round(slope * 4 + intercept)), p.id);
        updated++;
      }

      if (updated > 0) console.log(`[TrendAgent] Updated forecasts for ${updated} products`);
    },
  });
}

function makeCacheWarmupAgent(db: Db) {
  const stmtTrending = db.prepare(`
    SELECT p.*, m.name as manufacturer_name, COUNT(av.id) as ar_views_7d
    FROM products p
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
    LEFT JOIN ar_views av ON av.model_id = p.id
      AND av.created_at >= datetime('now', '-7 days')
    WHERE p.is_active = 1
    GROUP BY p.id
    ORDER BY ar_views_7d DESC, p.id DESC
    LIMIT 8
  `);
  const stmtAll = db.prepare(`
    SELECT p.*, m.name as manufacturer_name
    FROM products p
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE p.is_active = 1
    ORDER BY p.id DESC
    LIMIT 50
  `);

  return new Agent({
    db, name: "cache-warmup", intervalMs: 15 * 60 * 1000,
    run() {
      const trending = stmtTrending.all();
      catalogCache.set("cat:trending:8", trending);
      const all = stmtAll.all();
      catalogCache.set("cat:products::", all);
      console.log(`[CacheAgent] Warmed ${trending.length} trending + ${all.length} products`);
    },
  });
}

export function startAgents(db: Db): () => void {
  const cleanups = [
    makeSecurityScanAgent(db).start(),
    makeTrendCalcAgent(db).start(),
    makeCacheWarmupAgent(db).start(),
  ];
  console.log("✓ Background agents started: security-scan, trend-calc, cache-warmup");
  return () => cleanups.forEach(c => c());
}
