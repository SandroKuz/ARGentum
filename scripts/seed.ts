/**
 * Seed demo data: manufacturers + demo door products with public GLB models.
 * Usage: npm run seed
 *
 * Safe to run multiple times (INSERT OR IGNORE).
 */
import Database from "better-sqlite3";
import { resolve } from "path";
import { existsSync } from "fs";
import "dotenv/config";

const DB_PATH = process.env.DB_PATH ?? resolve(process.cwd(), "data/ardesign.db");
if (!existsSync(resolve(process.cwd(), "data"))) {
  console.error("⚠  data/ directory not found. Start the server once first to create the DB, then run seed.");
  process.exit(1);
}

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

// ─── Manufacturers ────────────────────────────────────────────────────────────
const mfrs = [
  { name: "Дверная Компания «Арт»",   website: "https://ardesign.by" },
  { name: "БелДвери Про",              website: "https://ardesign.by" },
  { name: "Интерьер Люкс",             website: "https://ardesign.by" },
];

const insertMfr = db.prepare(`
  INSERT OR IGNORE INTO manufacturers (name, website)
  VALUES (@name, @website)
`);

for (const m of mfrs) insertMfr.run(m);

const getMfr = (name: string) =>
  (db.prepare("SELECT id FROM manufacturers WHERE name = ?").get(name) as { id: number } | undefined)?.id;

// ─── Demo seller account ──────────────────────────────────────────────────────
// Creates demo@ardesign.by / demo1234 seller if not present
import bcrypt from "bcryptjs";

const existingDemo = db.prepare("SELECT id FROM users WHERE email = ?").get("demo@ardesign.by") as { id: number } | undefined;
let demoSellerId = existingDemo?.id;

if (!demoSellerId) {
  const hash = await bcrypt.hash("demo1234", 10);
  const r = db.prepare(`
    INSERT INTO users (email, password_hash, role, plan, name, is_active)
    VALUES ('demo@ardesign.by', ?, 'seller', 'pro', 'Демо Продавец', 1)
  `).run(hash);
  demoSellerId = r.lastInsertRowid as number;
  console.log("✓ Created demo seller: demo@ardesign.by / demo1234");
}

// ─── Products ─────────────────────────────────────────────────────────────────
// Public GLB files — model-viewer official examples + well-known public CDNs
// Thumbnails from Unsplash free images (interior doors category)
const products = [
  // ── ENTRANCE DOORS ────────────────────────────────────────────────────────
  {
    name:            "Входная дверь «Флоренция»",
    description:     "Металлическая входная дверь с тёплым шпоном дуба. Три контура уплотнения, класс взломостойкости RC2.",
    model_url:       "https://modelviewer.dev/shared-assets/models/Astronaut.glb",
    thumbnail_url:   "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&q=80",
    price:           1490,
    category:        "entrance",
    manufacturer_id: getMfr("Дверная Компания «Арт»"),
    width_mm:        960,
    height_mm:       2050,
    depth_mm:        70,
  },
  {
    name:            "Входная дверь «Милан»",
    description:     "Стальная дверь со скрытыми петлями и порошковым покрытием. Магнитный замок Abloy.",
    model_url:       "https://modelviewer.dev/shared-assets/models/NeilArmstrong.glb",
    thumbnail_url:   "https://images.unsplash.com/photo-1600585154363-67eb9e2e2099?w=400&q=80",
    price:           1890,
    category:        "entrance",
    manufacturer_id: getMfr("БелДвери Про"),
    width_mm:        960,
    height_mm:       2100,
    depth_mm:        75,
  },
  // ── INTERIOR DOORS ────────────────────────────────────────────────────────
  {
    name:            "Межкомнатная дверь «Скандинав» (Беле Дуб)",
    description:     "Лёгкая межкомнатная дверь в скандинавском стиле. Белёный дуб, матовое стекло «сатин».",
    model_url:       "https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/SheenChair/glTF-Binary/SheenChair.glb",
    thumbnail_url:   "https://images.unsplash.com/photo-1631889993959-41b4e9c6e3c5?w=400&q=80",
    price:           390,
    category:        "interior",
    manufacturer_id: getMfr("Интерьер Люкс"),
    width_mm:        800,
    height_mm:       2000,
    depth_mm:        38,
  },
  {
    name:            "Межкомнатная дверь «Граф» (Венге)",
    description:     "Массивная дверь из MDF с плёнкой венге. Декоративные молдинги, фурнитура матовый чёрный.",
    model_url:       "https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/ChairDamaskPurple/glTF-Binary/ChairDamaskPurple.glb",
    thumbnail_url:   "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400&q=80",
    price:           520,
    category:        "interior",
    manufacturer_id: getMfr("Дверная Компания «Арт»"),
    width_mm:        900,
    height_mm:       2050,
    depth_mm:        40,
  },
  {
    name:            "Межкомнатная дверь «Модерн» (Серый Бетон)",
    description:     "Дверь в стиле лофт. Серый бетон + алюминиевый профиль. Вставка матового стекла 60%.",
    model_url:       "https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/DragonAttenuation/glTF-Binary/DragonAttenuation.glb",
    thumbnail_url:   "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400&q=80",
    price:           650,
    category:        "interior",
    manufacturer_id: getMfr("БелДвери Про"),
    width_mm:        900,
    height_mm:       2100,
    depth_mm:        40,
  },
  {
    name:            "Межкомнатная дверь «Классик» (Орех)",
    description:     "Классическая дверь с натуральным шпоном ореха. Патина золото, три декоративные вставки.",
    model_url:       "https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/WaterBottle/glTF-Binary/WaterBottle.glb",
    thumbnail_url:   "https://images.unsplash.com/photo-1631889993959-41b4e9c6e3c5?w=400&q=80&fit=crop&crop=left",
    price:           780,
    category:        "interior",
    manufacturer_id: getMfr("Интерьер Люкс"),
    width_mm:        800,
    height_mm:       2000,
    depth_mm:        42,
  },
  {
    name:            "Раздвижная система «Лайт» (Белый Ясень)",
    description:     "Раздвижная дверь-купе. Белый ясень, рельсовая система HETTICH Silent 80 кг.",
    model_url:       "https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/StainedGlassLamp/glTF-Binary/StainedGlassLamp.glb",
    thumbnail_url:   "https://images.unsplash.com/photo-1616594039964-ae9021a400a0?w=400&q=80",
    price:           860,
    category:        "interior",
    manufacturer_id: getMfr("Дверная Компания «Арт»"),
    width_mm:        900,
    height_mm:       2100,
    depth_mm:        35,
  },
  {
    name:            "Входная дверь «Премиум» (Антрацит)",
    description:     "Люкс-сегмент. Сталь 2 мм + МДФ 10 мм. Графитовый антрацит, скрытые петли, биометрический замок.",
    model_url:       "https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/DamagedHelmet/glTF-Binary/DamagedHelmet.glb",
    thumbnail_url:   "https://images.unsplash.com/photo-1600121848594-d8644e57abab?w=400&q=80",
    price:           2490,
    category:        "entrance",
    manufacturer_id: getMfr("Интерьер Люкс"),
    width_mm:        1000,
    height_mm:       2150,
    depth_mm:        85,
  },
];

const insertProduct = db.prepare(`
  INSERT OR IGNORE INTO products
    (name, description, model_url, thumbnail_url, price, category, manufacturer_id, seller_id, width_mm, height_mm, depth_mm, is_active)
  VALUES
    (@name, @description, @model_url, @thumbnail_url, @price, @category, @manufacturer_id, @seller_id, @width_mm, @height_mm, @depth_mm, 1)
`);

let inserted = 0;
for (const p of products) {
  const r = insertProduct.run({ ...p, seller_id: demoSellerId });
  if (r.changes > 0) inserted++;
}

console.log(`✓ Seeded ${inserted} new products (${products.length - inserted} already existed).`);
console.log(`\n  Open: http://localhost:5173  (or :3000 in production)`);
console.log(`  Demo login: demo@ardesign.by / demo1234\n`);

db.close();
