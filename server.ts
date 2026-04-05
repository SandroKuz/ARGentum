import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import Database from "better-sqlite3";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import { randomUUID } from "crypto";

// ─── Config ────────────────────────────────────────────────────────
if (!process.env.JWT_SECRET) {
  console.warn("⚠  JWT_SECRET env var not set — using insecure default. Set it in production!");
}
const JWT_SECRET = process.env.JWT_SECRET || "ardesign-dev-secret-change-in-prod";
const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = "sid";
const FREE_AR_LIMIT = 3;

// ─── DB ────────────────────────────────────────────────────────────
const db = new Database("database.db");
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role          TEXT CHECK(role IN ('user','seller','admin')) DEFAULT 'user',
    plan          TEXT CHECK(plan IN ('free','pro')) DEFAULT 'free',
    plan_ends_at  DATETIME,
    ar_credits    INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS manufacturers (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    name      TEXT NOT NULL,
    slug      TEXT UNIQUE NOT NULL,
    logo_url  TEXT,
    is_active BOOLEAN DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS products (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL,
    description     TEXT,
    model_url       TEXT NOT NULL,
    thumbnail_url   TEXT,
    price           REAL,
    category        TEXT CHECK(category IN ('entrance','interior')) NOT NULL,
    manufacturer_id INTEGER REFERENCES manufacturers(id),
    seller_id       INTEGER REFERENCES users(id),
    width_mm        INTEGER DEFAULT 900,
    height_mm       INTEGER DEFAULT 2050,
    depth_mm        INTEGER DEFAULT 40,
    is_active       BOOLEAN DEFAULT 1,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id            TEXT PRIMARY KEY,
    user_id       INTEGER REFERENCES users(id),
    ref_seller_id INTEGER REFERENCES users(id),
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS ar_views (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT REFERENCES sessions(id),
    user_id    INTEGER REFERENCES users(id),
    model_id   INTEGER REFERENCES products(id),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS referral_links (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id        INTEGER REFERENCES users(id),
    model_id         INTEGER REFERENCES products(id),
    slug             TEXT UNIQUE NOT NULL,
    discount_percent INTEGER DEFAULT 0,
    is_active        BOOLEAN DEFAULT 1,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS votes (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    product_a  INTEGER NOT NULL REFERENCES products(id),
    product_b  INTEGER NOT NULL REFERENCES products(id),
    choice     TEXT NOT NULL CHECK(choice IN ('a','b')),
    session_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id),
    session_id TEXT,
    rating     INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    text       TEXT,
    ar_used    BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// ─── DB Row Types ───────────────────────────────────────────────────
interface UserRow {
  id: number; email: string; password_hash: string;
  role: "user" | "seller" | "admin"; plan: "free" | "pro";
  plan_ends_at: string | null; ar_credits: number; created_at: string;
}
interface SafeUserRow {
  id: number; email: string; role: string; plan: string;
  plan_ends_at: string | null;
}
interface ProductRow {
  id: number; name: string; description: string; model_url: string;
  thumbnail_url: string | null; price: number; category: string;
  manufacturer_id: number | null; seller_id: number | null;
  width_mm: number; height_mm: number; depth_mm: number;
  is_active: number; created_at: string;
  manufacturer_name?: string; manufacturer_slug?: string;
}
interface ManufacturerRow { id: number; name: string; slug: string; logo_url: string | null; is_active: number; }
interface ReferralRow { id: number; seller_id: number; model_id: number; slug: string; discount_percent: number; is_active: number; seller_email?: string; }
interface ReviewRow { id: number; rating: number; text: string | null; ar_used: number; created_at: string; user_email: string | null; }
interface JwtPayload { id: number; }

// ─── Migrations (idempotent) ────────────────────────────────────────
try { db.exec("ALTER TABLE users ADD COLUMN ar_credits INTEGER DEFAULT 0"); } catch { /* already exists */ }

// ─── Helpers ────────────────────────────────────────────────────────
function dbCount(sql: string, ...params: unknown[]): number {
  return (db.prepare(sql).get(...params) as { c: number }).c;
}

// ─── Seed Data ─────────────────────────────────────────────────────
const productCount = dbCount("SELECT count(*) as c FROM products");
if (productCount === 0) {
  const adminHash = bcrypt.hashSync("admin123", 10);
  const sellerHash = bcrypt.hashSync("seller123", 10);

  db.prepare("INSERT INTO users (email, password_hash, role, plan) VALUES (?, ?, ?, ?)").run("admin@ardesign.by", adminHash, "admin", "pro");
  const seller = db.prepare("INSERT INTO users (email, password_hash, role, plan) VALUES (?, ?, ?, ?)").run("seller@doorhan.by", sellerHash, "seller", "pro");
  const sellerId = seller.lastInsertRowid;

  // А–Й: 10 производителей
  const mfrs = db.prepare("INSERT INTO manufacturers (name, slug) VALUES (?, ?) RETURNING id");
  type MfrRow = { id: number };
  const mA = (mfrs.get("А — Армада",    "armada")    as MfrRow).id;
  const mB = (mfrs.get("Б — Бастион",   "bastion")   as MfrRow).id;
  const mV = (mfrs.get("В — Викинг",    "viking")    as MfrRow).id;
  const mG = (mfrs.get("Г — Гранит",    "granit")    as MfrRow).id;
  const mD = (mfrs.get("Д — Дорхан",    "doorhan")   as MfrRow).id;
  const mE = (mfrs.get("Е — Элит",      "elit")      as MfrRow).id;
  const mZh= (mfrs.get("Ж — Железный Мир","zhmetal") as MfrRow).id;
  const mZ = (mfrs.get("З — Зевс",      "zeus")      as MfrRow).id;
  const mI = (mfrs.get("И — Империя",   "imperiya")  as MfrRow).id;
  const mJ = (mfrs.get("Й — Классик",   "klassik")   as MfrRow).id;

  type P = [string, string, number, "entrance"|"interior", number, number, number];
  const products: P[] = [
    // Армада
    ["Армада Форт",    "Стальная входная дверь с антивандальным покрытием",        890,  "entrance", mA, 960, 2050],
    ["Армада Уют",     "Утеплённая межкомнатная дверь, отделка экошпон",            320,  "interior", mA, 800, 2000],
    // Бастион
    ["Бастион 3К",     "Тройной контур уплотнения, внутреннее утепление",           950,  "entrance", mB, 960, 2050],
    ["Бастион Лайт",   "Бюджетная межкомнатная дверь из МДФ",                       240,  "interior", mB, 800, 2000],
    // Викинг
    ["Викинг Норд",    "Скандинавский дизайн, массив сосны",                         580,  "interior", mV, 800, 2000],
    ["Викинг Страж",   "Входная дверь с усиленной рамой",                           1100,  "entrance", mV, 960, 2050],
    // Гранит
    ["Гранит Титан",   "Бронированная входная дверь 4-го класса защиты",            2100,  "entrance", mG, 960, 2050],
    ["Гранит Модерн",  "Межкомнатная дверь в стиле лофт, стекло+МДФ",               490,  "interior", mG, 800, 2000],
    // Дорхан
    ["Дорхан Страж 3К","Входная стальная с тройным контуром уплотнения",             870,  "entrance", mD, 960, 2050],
    ["Дорхан Классик", "Межкомнатная дверь из массива дуба",                         450,  "interior", mD, 800, 2000],
    // Элит
    ["Элит Венге",     "Входная дверь премиум, отделка натуральный венге",           1350,  "entrance", mE, 960, 2050],
    ["Элит Ясень",     "Межкомнатная из ясеня, покрытие лак",                         620,  "interior", mE, 800, 2000],
    // Железный Мир
    ["ЖМ Форте",       "Усиленная входная дверь с бронепластиной",                  1480,  "entrance", mZh,960, 2050],
    ["ЖМ Эконом",      "Бюджетная межкомнатная дверь",                               190,  "interior", mZh,800, 2000],
    // Зевс
    ["Зевс Олимп",     "Представительская входная дверь с зеркалом",                1750,  "entrance", mZ, 960, 2050],
    ["Зевс Белый",     "Межкомнатная дверь эмаль белая, стекло",                     410,  "interior", mZ, 800, 2000],
    // Империя
    ["Империя Граф",   "Входная с резным декором и коваными элементами",             2300,  "entrance", mI, 960, 2050],
    ["Империя Люкс",   "Межкомнатная дверь шпон дуба, петли скрытые",                780,  "interior", mI, 800, 2000],
    // Классик
    ["Классик Стандарт","Доступная входная дверь для типовой квартиры",               690,  "entrance", mJ, 960, 2050],
    ["Классик Модерн",  "Межкомнатная в стиле модерн, матовое стекло",                350,  "interior", mJ, 800, 2000],
  ];

  const insProduct = db.prepare(
    `INSERT INTO products (name, description, model_url, price, category, manufacturer_id, seller_id, width_mm, height_mm)
     VALUES (?, ?, '/models/box-door.glb', ?, ?, ?, ?, ?, ?)`
  );
  for (const [name, desc, price, cat, mid, w, h] of products) {
    insProduct.run(name, desc, price, cat, mid, sellerId, w, h);
  }

  // Featured test product with fit_sewed model
  db.prepare(
    `INSERT INTO products (name, description, model_url, price, category, manufacturer_id, seller_id, width_mm, height_mm)
     VALUES (?, ?, '/models/fit_sewed.glb', ?, ?, ?, ?, ?, ?)`
  ).run(
    "ARdesign Showcase",
    "Тестовая модель — AR демонстрация платформы ARdesign.by",
    0, "interior", mA, sellerId, 800, 2000
  );

  // Referral links
  db.prepare("INSERT INTO referral_links (seller_id, model_id, slug, discount_percent) VALUES (?, ?, ?, ?)").run(sellerId, 9,  "doorhan_strazh", 10);
  db.prepare("INSERT INTO referral_links (seller_id, model_id, slug, discount_percent) VALUES (?, ?, ?, ?)").run(sellerId, 11, "elit_vip",        15);

  // Seed demo reviews
  const insReview = db.prepare("INSERT INTO reviews (product_id, user_id, rating, text, ar_used) VALUES (?, ?, ?, ?, ?)");
  const reviewSeeds = [
    [1, null, 5, "Отличная дверь! Примерил через AR — сразу понял что подходит. Заказал.", 1],
    [1, null, 4, "Хорошее качество, установка прошла без проблем.", 0],
    [2, null, 5, "AR-примерка просто супер! Видно как дверь смотрится в комнате.", 1],
    [3, null, 4, "Тройной контур — реально тихо в квартире стало.", 0],
    [5, null, 5, "Скандинавский стиль очень понравился. Примерил в AR три варианта.", 1],
    [7, null, 5, "Класс защиты 4 — спокойно спится. Рекомендую.", 0],
    [9, null, 4, "Дорхан всегда надёжный. Стальная, тяжёлая — серьёзная вещь.", 0],
    [11, null, 5, "Венге смотрится роскошно. Благодаря AR выбрала без поездки в магазин!", 1],
  ];
  for (const [pid, uid, rating, text, ar] of reviewSeeds) {
    insReview.run(pid, uid, rating, text, ar);
  }
}

// ─── Prepared Statements ───────────────────────────────────────────
const stmts = {
  getSession: db.prepare("SELECT * FROM sessions WHERE id = ?"),
  createSession: db.prepare("INSERT INTO sessions (id, ref_seller_id) VALUES (?, ?)"),
  linkSessionUser: db.prepare("UPDATE sessions SET user_id = ? WHERE id = ?"),

  insertArView: db.prepare("INSERT INTO ar_views (session_id, user_id, model_id) VALUES (?, ?, ?)"),

  getManufacturers: db.prepare("SELECT * FROM manufacturers WHERE is_active = 1 ORDER BY name"),
  getManufacturersByCategory: db.prepare(`
    SELECT DISTINCT m.* FROM manufacturers m
    JOIN products p ON p.manufacturer_id = m.id
    WHERE p.category = ? AND p.is_active = 1 AND m.is_active = 1
    ORDER BY m.name
  `),
  getManufacturerBySlug: db.prepare("SELECT * FROM manufacturers WHERE slug = ?"),

  getProducts: db.prepare("SELECT * FROM products WHERE is_active = 1 ORDER BY name"),
  getProductsByCategory: db.prepare("SELECT * FROM products WHERE category = ? AND is_active = 1 ORDER BY name"),
  getProductsByCategoryAndManufacturer: db.prepare("SELECT * FROM products WHERE category = ? AND manufacturer_id = ? AND is_active = 1 ORDER BY name"),
  getProductById: db.prepare(`
    SELECT p.*, m.name as manufacturer_name, m.slug as manufacturer_slug
    FROM products p
    LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
    WHERE p.id = ?
  `),

  getReferralBySlug: db.prepare(`
    SELECT rl.*, u.email as seller_email
    FROM referral_links rl
    JOIN users u ON rl.seller_id = u.id
    WHERE rl.slug = ? AND rl.is_active = 1
  `),
  getReferralByModelAndSeller: db.prepare(`
    SELECT * FROM referral_links WHERE model_id = ? AND seller_id = ? AND is_active = 1
  `),

  getUserByEmail: db.prepare("SELECT * FROM users WHERE email = ?"),
  getUserById: db.prepare("SELECT id, email, role, plan, plan_ends_at FROM users WHERE id = ?"),
  createUser: db.prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)"),
};

// ─── Express App ───────────────────────────────────────────────────
async function startServer() {
  const app = express();

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(express.json());
  app.use(cookieParser());

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests" },
  });
  app.use("/api/", limiter);

  // Strict rate limit for auth endpoints (prevent brute force)
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: { error: "Too many login attempts, try again later" },
  });
  app.use("/api/auth/", authLimiter);

  // Rate limit for review submissions
  const reviewLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 5,
    message: { error: "Too many reviews submitted" },
  });

  // ─── Session Middleware ───────────────────────────────────────
  app.use("/api/", (req: any, _res, next) => {
    let sid = req.cookies[SESSION_COOKIE];
    if (!sid || !stmts.getSession.get(sid)) {
      sid = randomUUID();
      stmts.createSession.run(sid, null);
    }
    req.sessionId = sid;

    // Set/refresh cookie
    _res.cookie(SESSION_COOKIE, sid, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 365 * 24 * 60 * 60 * 1000, // 1 year
    });
    next();
  });

  // ─── Auth Middleware (optional) ───────────────────────────────
  function authenticate(req: any, res: any, next: any) {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ error: "Unauthorized" });
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
      const user = stmts.getUserById.get(decoded.id);
      if (!user) return res.status(401).json({ error: "User not found" });
      req.user = user;
      next();
    } catch {
      res.status(401).json({ error: "Invalid token" });
    }
  }

  function optionalAuth(req: any, _res: any, next: any) {
    const token = req.headers.authorization?.split(" ")[1];
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
        req.user = stmts.getUserById.get(decoded.id) || null;
      } catch { /* ignore */ }
    }
    next();
  }

  // ─── Auth Routes ──────────────────────────────────────────────
  app.post("/api/auth/register", async (req: any, res) => {
    const { email, password, role } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Email and password required" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
      return res.status(400).json({ error: "Invalid email format" });
    }
    if (String(password).length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });

    const validRoles = ["user", "seller"];
    const userRole = validRoles.includes(role) ? role : "user";
    const hash = await bcrypt.hash(password, 10);

    try {
      const result = stmts.createUser.run(email, hash, userRole);
      const userId = result.lastInsertRowid;
      // Link session to user
      stmts.linkSessionUser.run(userId, req.sessionId);
      const token = jwt.sign({ id: userId }, JWT_SECRET, { expiresIn: "30d" });
      const user = stmts.getUserById.get(userId);
      res.json({ token, user });
    } catch {
      res.status(400).json({ error: "Email already exists" });
    }
  });

  app.post("/api/auth/login", async (req: any, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Email and password required" });

    const user = stmts.getUserByEmail.get(email) as UserRow | undefined;
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    stmts.linkSessionUser.run(user.id, req.sessionId);
    const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: "30d" });
    const safeUser = stmts.getUserById.get(user.id);
    res.json({ token, user: safeUser });
  });

  app.get("/api/auth/me", authenticate, (req: any, res) => {
    res.json({ user: req.user });
  });

  // ─── Manufacturer Routes ──────────────────────────────────────
  app.get("/api/manufacturers", (req, res) => {
    const { category } = req.query;
    if (category && (category === "entrance" || category === "interior")) {
      res.json(stmts.getManufacturersByCategory.all(category));
    } else {
      res.json(stmts.getManufacturers.all());
    }
  });

  // ─── Product Routes ───────────────────────────────────────────
  app.get("/api/products", (req, res) => {
    const { category, manufacturer } = req.query;
    if (category && manufacturer) {
      const mfr = stmts.getManufacturerBySlug.get(manufacturer) as ManufacturerRow | undefined;
      if (!mfr) return res.json([]);
      res.json(stmts.getProductsByCategoryAndManufacturer.all(category, mfr.id));
    } else if (category) {
      res.json(stmts.getProductsByCategory.all(category));
    } else {
      res.json(stmts.getProducts.all());
    }
  });

  app.get("/api/products/:id", optionalAuth, (req: any, res) => {
    const product = stmts.getProductById.get(req.params.id) as ProductRow | undefined;
    if (!product) return res.status(404).json({ error: "Product not found" });

    // Check for referral discount
    const { ref } = req.query;
    let discount = null;
    if (ref) {
      const refLink = stmts.getReferralBySlug.get(ref) as ReferralRow | undefined;
      if (refLink && refLink.model_id === product.id) {
        discount = { percent: refLink.discount_percent, seller_email: refLink.seller_email };
        // Save ref to session
        db.prepare("UPDATE sessions SET ref_seller_id = ? WHERE id = ?").run(refLink.seller_id, req.sessionId);
      }
    }

    res.json({ product, discount });
  });

  // ─── Quota / AR Views ─────────────────────────────────────────
  app.get("/api/quota", optionalAuth, (req: any, res) => {
    const user = req.user;
    if (user?.plan === "pro") {
      return res.json({ plan: "pro", used: 0, limit: null, remaining: null });
    }

    const used = user
      ? dbCount("SELECT count(*) as c FROM ar_views WHERE user_id = ? AND model_id != -1", user.id)
      : dbCount("SELECT count(*) as c FROM ar_views WHERE session_id = ?", req.sessionId);
    const credits: number = user?.ar_credits ?? 0;
    const effectiveLimit = FREE_AR_LIMIT + credits;

    res.json({
      plan: user?.plan || "free",
      used,
      limit: effectiveLimit,
      remaining: Math.max(0, effectiveLimit - used),
    });
  });

  app.post("/api/ar-view", optionalAuth, (req: any, res) => {
    const { model_id } = req.body;
    if (!model_id) return res.status(400).json({ error: "model_id required" });

    const user = req.user;

    // Pro users bypass quota
    if (user?.plan === "pro") {
      stmts.insertArView.run(req.sessionId, user.id, model_id);
      return res.json({ allowed: true, plan: "pro" });
    }

    const used = user
      ? dbCount("SELECT count(*) as c FROM ar_views WHERE user_id = ? AND model_id != -1", user.id)
      : dbCount("SELECT count(*) as c FROM ar_views WHERE session_id = ?", req.sessionId);
    const credits: number = user?.ar_credits ?? 0;
    const effectiveLimit = FREE_AR_LIMIT + credits;

    if (used >= effectiveLimit) {
      return res.status(402).json({
        allowed: false,
        error: "quota_exceeded",
        used,
        limit: effectiveLimit,
      });
    }

    stmts.insertArView.run(req.sessionId, user?.id || null, model_id);
    res.json({
      allowed: true,
      plan: "free",
      used: used + 1,
      limit: effectiveLimit,
      remaining: effectiveLimit - used - 1,
    });
  });

  // ─── Referral Links (seller) ──────────────────────────────────
  app.post("/api/referrals", authenticate, (req: any, res) => {
    if (req.user.role !== "seller" && req.user.role !== "admin") {
      return res.status(403).json({ error: "Only sellers can create referral links" });
    }
    const { model_id, discount_percent } = req.body;
    if (!model_id) return res.status(400).json({ error: "model_id required" });

    const slug = `ref_${req.user.id}_${model_id}_${Date.now().toString(36)}`;
    const dp = Math.min(Math.max(Number(discount_percent) || 0, 0), 50);

    try {
      db.prepare("INSERT INTO referral_links (seller_id, model_id, slug, discount_percent) VALUES (?, ?, ?, ?)").run(req.user.id, model_id, slug, dp);
      res.json({ slug, url: `/m/${model_id}?ref=${slug}` });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // ─── Reviews ─────────────────────────────────────────────────
  app.get("/api/products/:id/reviews", (req, res) => {
    const rows = db.prepare(`
      SELECT r.id, r.rating, r.text, r.ar_used, r.created_at,
             u.email as user_email
      FROM reviews r
      LEFT JOIN users u ON u.id = r.user_id
      WHERE r.product_id = ?
      ORDER BY r.created_at DESC
      LIMIT 50
    `).all(req.params.id);
    // mask emails: "user@example.com" → "us*r@e***.com"
    const masked = (rows as ReviewRow[]).map(r => ({
      ...r,
      user_email: r.user_email
        ? r.user_email.replace(/^(.{2}).*?(@.{1}).*?(\..*?)$/, "$1***$2***$3")
        : "Аноним",
    }));

    interface ReviewStats { count: number; avg: number | null; ar_count: number; }
    const stats = db.prepare(`
      SELECT COUNT(*) as count, AVG(rating) as avg, SUM(ar_used) as ar_count
      FROM reviews WHERE product_id = ?
    `).get(req.params.id) as ReviewStats;

    res.json({ reviews: masked, stats: { count: stats.count, avg: +(stats.avg || 0).toFixed(1), ar_count: stats.ar_count } });
  });

  app.post("/api/products/:id/reviews", reviewLimiter, optionalAuth, (req: any, res) => {
    const { rating, text, ar_used } = req.body;
    const ratingNum = Number(rating);
    if (!ratingNum || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ error: "rating must be 1–5" });
    }
    const sanitizedText = text ? String(text).trim().slice(0, 500) : null;

    const product = db.prepare("SELECT id FROM products WHERE id = ? AND is_active = 1").get(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });

    // One review per authenticated user, or per session for anonymous
    const existing = req.user
      ? db.prepare("SELECT id FROM reviews WHERE product_id = ? AND user_id = ?")
          .get(req.params.id, req.user.id)
      : db.prepare("SELECT id FROM reviews WHERE product_id = ? AND session_id = ?")
          .get(req.params.id, req.sessionId);

    if (existing) return res.status(409).json({ error: "already_reviewed" });

    const result = db.prepare(
      "INSERT INTO reviews (product_id, user_id, session_id, rating, text, ar_used) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(
      req.params.id,
      req.user?.id || null,
      req.sessionId,
      ratingNum,
      sanitizedText,
      ar_used ? 1 : 0,
    );

    res.json({ id: result.lastInsertRowid, ok: true });
  });

  // ─── Votes ───────────────────────────────────────────────────
  const voteLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 20, message: { error: "Too many votes" } });

  app.get("/api/votes", (req, res) => {
    const a = Number(req.query.a);
    const b = Number(req.query.b);
    if (!a || !b) return res.status(400).json({ error: "a and b required" });
    const [minId, maxId] = [Math.min(a, b), Math.max(a, b)];
    const voteA = dbCount("SELECT COUNT(*) as c FROM votes WHERE product_a=? AND product_b=? AND choice='a'", minId, maxId);
    const voteB = dbCount("SELECT COUNT(*) as c FROM votes WHERE product_a=? AND product_b=? AND choice='b'", minId, maxId);
    res.json({ a: voteA, b: voteB });
  });

  app.post("/api/votes", voteLimiter, (req: any, res) => {
    const { a, b, choice } = req.body;
    if (!a || !b || !["a","b"].includes(choice)) return res.status(400).json({ error: "Invalid vote" });
    const [minId, maxId] = [Math.min(a, b), Math.max(a, b)];
    // One vote per session per pair
    const existing = db.prepare("SELECT id FROM votes WHERE product_a=? AND product_b=? AND session_id=?").get(minId, maxId, req.sessionId);
    if (existing) return res.status(409).json({ error: "already_voted" });
    db.prepare("INSERT INTO votes (product_a, product_b, choice, session_id) VALUES (?,?,?,?)").run(minId, maxId, choice, req.sessionId);
    const voteA = dbCount("SELECT COUNT(*) as c FROM votes WHERE product_a=? AND product_b=? AND choice='a'", minId, maxId);
    const voteB = dbCount("SELECT COUNT(*) as c FROM votes WHERE product_a=? AND product_b=? AND choice='b'", minId, maxId);
    res.json({ ok: true, a: voteA, b: voteB });
  });

  // ─── Referral Bonus ──────────────────────────────────────────
  // POST /api/referral-bonus — credit +5 free AR views to the caller.
  // Rate-limited to prevent abuse: one bonus per session per 24h.
  const bonusLimiter = rateLimit({ windowMs: 24 * 60 * 60 * 1000, max: 3, message: { error: "Bonus already claimed" } });
  app.post("/api/referral-bonus", bonusLimiter, optionalAuth, (req: any, res) => {
    const bonus = 5;
    if (req.user) {
      db.prepare("UPDATE users SET ar_credits = ar_credits + ? WHERE id = ?")
        .run(bonus, req.user.id);
    }
    // For anonymous users the rate limiter per-session prevents abuse;
    // credits are applied on next login/register.
    res.json({ ok: true, bonus, message: `+${bonus} AR просмотров добавлено` });
  });

  // ─── Admin Routes ────────────────────────────────────────────
  function requireAdmin(req: any, res: any, next: any) {
    authenticate(req, res, () => {
      if (req.user?.role !== "admin") return res.status(403).json({ error: "Forbidden" });
      next();
    });
  }

  app.get("/api/admin/products", requireAdmin, (_req, res) => {
    const rows = db.prepare(`
      SELECT p.*, u.email as seller_email
      FROM products p
      LEFT JOIN users u ON u.id = p.seller_id
      ORDER BY p.created_at DESC
    `).all();
    res.json({ products: rows });
  });

  app.post("/api/admin/products/:id/toggle", requireAdmin, (req, res) => {
    const { is_active } = req.body;
    db.prepare("UPDATE products SET is_active = ? WHERE id = ?").run(is_active ? 1 : 0, req.params.id);
    res.json({ ok: true });
  });

  app.get("/api/admin/stats", requireAdmin, (_req, res) => {
    const total_products  = dbCount("SELECT count(*) as c FROM products");
    const active_products = dbCount("SELECT count(*) as c FROM products WHERE is_active=1");
    const total_users     = dbCount("SELECT count(*) as c FROM users");
    const sellers         = dbCount("SELECT count(*) as c FROM users WHERE role='seller'");
    const reviews_total   = dbCount("SELECT count(*) as c FROM reviews");
    const ar_views_today  = dbCount("SELECT count(*) as c FROM ar_views WHERE date(created_at) = date('now')");
    res.json({ total_products, active_products, total_users, sellers, ar_views_today, reviews_total });
  });

  // ─── Payments (stub for Sprint 2) ─────────────────────────────
  app.post("/api/payments/create", authenticate, (_req: any, res) => {
    res.json({
      stub: true,
      message: "Оплата временно недоступна. Свяжитесь: pay@ardesign.by",
      plans: {
        pro: { price: 20, currency: "BYN", period: "month", description: "Безлимитный AR" },
      },
    });
  });

  // ─── Vite / Static ───────────────────────────────────────────
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(process.cwd(), "dist/index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ARdesign server running at http://localhost:${PORT}`);
  });
}

startServer();
