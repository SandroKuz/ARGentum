/**
 * Seed manufacturers from a curated CSV.
 *
 * Usage: npm run seed:manufacturers
 *   or:  DATABASE_URL=database.db npx tsx scripts/seed-manufacturers.ts
 *
 * Data source: data/manufacturers-by-doors.csv — public BY manufacturer
 * names from their own websites + business registries. Idempotent: same
 * slug is skipped via INSERT OR IGNORE, no duplicates.
 *
 * Why a separate seed script (not a one-shot in server.ts):
 *   - server.ts seeds 5 fixed example manufacturers for dev convenience.
 *     This script handles the *real catalogue* and runs explicitly when
 *     the operator decides — keeps prod startup fast and predictable.
 *   - Audit trail: every seed run prints a count of inserted / skipped.
 *
 * Legal note: all data is derived from publicly-published manufacturer
 * pages or the open МАРТ / Торговый реестр РБ. No competitor-marketplace
 * scraping. See data/manufacturers-by-doors.csv for source policy.
 */
import Database from "better-sqlite3";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const dbPath = process.env.DATABASE_URL || path.join(ROOT, "database.db");
const csvPath = path.join(ROOT, "data/manufacturers-by-doors.csv");

console.log(`[seed:manufacturers] DB: ${dbPath}`);
console.log(`[seed:manufacturers] CSV: ${csvPath}`);

const db = new Database(dbPath);
db.pragma("foreign_keys = ON");

// Make sure the table exists — defensive in case this script is run on a
// fresh DB before server.ts has booted.
db.exec(`
  CREATE TABLE IF NOT EXISTS manufacturers (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    name      TEXT NOT NULL,
    slug      TEXT UNIQUE NOT NULL,
    logo_url  TEXT,
    is_active BOOLEAN DEFAULT 1
  );
`);

const raw = readFileSync(csvPath, "utf-8");
const lines = raw.split(/\r?\n/);

const insert = db.prepare(
  "INSERT OR IGNORE INTO manufacturers (slug, name, is_active) VALUES (?, ?, ?)"
);

let parsed = 0;
let inserted = 0;
let skipped = 0;
let invalid = 0;

const txn = db.transaction((rows: { slug: string; name: string; is_active: number }[]) => {
  for (const r of rows) {
    const result = insert.run(r.slug, r.name, r.is_active);
    if (result.changes > 0) inserted++;
    else skipped++;
  }
});

const rows: { slug: string; name: string; is_active: number }[] = [];

for (const line of lines) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("slug,")) continue;
  parsed++;
  const parts = trimmed.split(",").map(s => s.trim());
  if (parts.length < 3) { invalid++; continue; }
  const [slug, name, activeStr] = parts;
  if (!/^[a-z0-9-]+$/.test(slug)) { invalid++; continue; }
  if (!name) { invalid++; continue; }
  const is_active = activeStr === "1" ? 1 : 0;
  rows.push({ slug, name, is_active });
}

txn(rows);

console.log(`[seed:manufacturers] Parsed: ${parsed} · Inserted: ${inserted} · Skipped (dup): ${skipped} · Invalid: ${invalid}`);

const total = (db.prepare("SELECT COUNT(*) as c FROM manufacturers").get() as { c: number }).c;
console.log(`[seed:manufacturers] Total in DB now: ${total}`);

db.close();
