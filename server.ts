import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import Database from "better-sqlite3";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import { randomUUID, createHmac } from "crypto";

// ─── Config ────────────────────────────────────────────────────────
const isProd = process.env.NODE_ENV === "production";
const JWT_ALGO = "HS256" as const;
if (!process.env.JWT_SECRET) {
  if (isProd) throw new Error("FATAL: JWT_SECRET env var not set. Refusing to start.");
  console.warn("⚠  JWT_SECRET not set — using insecure default (dev only).");
}
const JWT_SECRET = process.env.JWT_SECRET || "argentum-dev-secret-change-in-prod";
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
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    consent_given_at DATETIME,
    consent_ip    TEXT,
    consent_version TEXT DEFAULT '1.0'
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
  plan_ends_at: string | null; ar_credits: number;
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

// Count real AR views for a user or anonymous session (excludes bonus markers)
function countArViews(user: SafeUserRow | null, sessionId: string): number {
  return user
    ? dbCount("SELECT count(*) as c FROM ar_views WHERE user_id = ? AND model_id > 0 AND model_id != -999", user.id)
    : dbCount("SELECT count(*) as c FROM ar_views WHERE session_id = ?", sessionId);
}

// Create a signed JWT for a user
function createAuthToken(userId: number): string {
  return jwt.sign({ id: userId }, JWT_SECRET, { algorithm: JWT_ALGO, expiresIn: "7d" });
}

// Get vote counts for a product pair
function getVoteCounts(minId: number, maxId: number) {
  return {
    a: dbCount("SELECT COUNT(*) as c FROM votes WHERE product_a=? AND product_b=? AND choice='a'", minId, maxId),
    b: dbCount("SELECT COUNT(*) as c FROM votes WHERE product_a=? AND product_b=? AND choice='b'", minId, maxId),
  };
}

// ─── Seed Data ─────────────────────────────────────────────────────
const productCount = dbCount("SELECT count(*) as c FROM products");
if (productCount === 0) {
  const adminHash = bcrypt.hashSync("admin123", 10);
  const sellerHash = bcrypt.hashSync("seller123", 10);

  db.prepare("INSERT INTO users (email, password_hash, role, plan) VALUES (?, ?, ?, ?)").run("admin@argentum.by", adminHash, "admin", "pro");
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
    "ARGentum Showcase",
    "Тестовая модель — AR демонстрация платформы ARGentum",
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
  getProductsBySellerSlug: db.prepare(`
    SELECT p.* FROM products p
    JOIN users u ON p.seller_id = u.id
    WHERE REPLACE(REPLACE(LOWER(u.email), '@', '-'), '.', '-') = ? AND p.is_active = 1 ORDER BY p.name
  `),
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
  getUserById:    db.prepare("SELECT id, email, role, plan, plan_ends_at, ar_credits FROM users WHERE id = ?"),
  createUser:     db.prepare("INSERT INTO users (email, password_hash, role, consent_given_at, consent_ip, consent_version) VALUES (?, ?, ?, ?, ?, ?)"),

  // Inline queries moved to stmts for reuse + performance
  checkProductActive:  db.prepare("SELECT id FROM products WHERE id = ? AND is_active = 1"),
  checkReviewByUser:   db.prepare("SELECT id FROM reviews WHERE product_id = ? AND user_id = ?"),
  checkReviewBySession:db.prepare("SELECT id FROM reviews WHERE product_id = ? AND session_id = ?"),
  checkBonusToday:     db.prepare("SELECT id FROM ar_views WHERE user_id = ? AND model_id = -999 AND date(created_at) = ?"),
  insertBonusView:     db.prepare("INSERT INTO ar_views (session_id, user_id, model_id) VALUES (?, ?, ?)"),
  creditBonus:         db.prepare("UPDATE users SET ar_credits = MIN(ar_credits + ?, ?) WHERE id = ?"),
};

// ─── Express App ───────────────────────────────────────────────────
async function startServer() {
  const app = express();

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          // model-viewer requires its own module scripts
          "'wasm-unsafe-eval'",
          "unpkg.com",
          "cdn.jsdelivr.net",
        ],
        styleSrc: ["'self'", "'unsafe-inline'"], // CSS-in-JS needs unsafe-inline
        imgSrc: [
          "'self'",
          "data:",
          "blob:",
          // Only allow images from our own origin + well-known AR asset CDNs
          "*.argentum.by",
        ],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", "data:"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'", "blob:"],
        workerSrc: ["'self'", "blob:"],
        frameSrc: ["'none'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: isProd ? [] : null,
      },
    },
    // HSTS: 1 year, include subdomains
    hsts: isProd ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
    crossOriginEmbedderPolicy: false, // required for model-viewer WebXR
  }));
  app.use(express.json({ limit: "50kb" })); // prevent JSON body flooding
  app.use(cookieParser());

  // Global API limiter
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests" },
  });
  app.use("/api/", limiter);

  // Strict brute-force protection for auth
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: { error: "Too many login attempts, try again later" },
  });
  app.use("/api/auth/", authLimiter);

  // Public catalog reads — generous but bounded
  const readLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 60,
    message: { error: "Too many requests" },
  });

  // Write/action endpoints
  const reviewLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    message: { error: "Too many reviews submitted" },
  });

  // ─── Session Helpers ──────────────────────────────────────────
  const SESSION_MAX_AGE = 90 * 24 * 60 * 60 * 1000; // 90 days (was 1 year)
  const cookieOpts = () => ({
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProd,         // HTTPS-only in production
    maxAge: SESSION_MAX_AGE,
  });

  // Rotate session ID (call after login/register to prevent session fixation)
  function rotateSession(req: any, res: any, userId: number): string {
    const newSid = randomUUID();
    stmts.createSession.run(newSid, null);
    stmts.linkSessionUser.run(userId, newSid);
    res.cookie(SESSION_COOKIE, newSid, cookieOpts());
    req.sessionId = newSid;
    return newSid;
  }

  // ─── Session Middleware ───────────────────────────────────────
  app.use("/api/", (req: any, _res, next) => {
    let sid = req.cookies[SESSION_COOKIE];
    // Security: reject unknown/tampered session IDs
    if (!sid || typeof sid !== "string" || sid.length > 64 || !stmts.getSession.get(sid)) {
      sid = randomUUID();
      stmts.createSession.run(sid, null);
    }
    req.sessionId = sid;
    _res.cookie(SESSION_COOKIE, sid, cookieOpts());
    next();
  });

  // ─── Auth Middleware ──────────────────────────────────────────
  function authenticate(req: any, res: any, next: any) {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ error: "Unauthorized" });
    try {
      // Security: pin algorithm to HS256 — prevents "none" algorithm attack
      const decoded = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGO] }) as JwtPayload;
      const user = stmts.getUserById.get(decoded.id);
      // Security: unified error message — don't reveal if user exists
      if (!user) return res.status(401).json({ error: "Unauthorized" });
      req.user = user;
      next();
    } catch {
      res.status(401).json({ error: "Unauthorized" });
    }
  }

  function optionalAuth(req: any, _res: any, next: any) {
    const token = req.headers.authorization?.split(" ")[1];
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGO] }) as JwtPayload;
        req.user = stmts.getUserById.get(decoded.id) || null;
      } catch { /* invalid token — treat as anonymous */ }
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
    if (String(password).length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });

    // Security: only "user" and "seller" are self-registerable — admin must be assigned in DB
    const userRole: "user" | "seller" = role === "seller" ? "seller" : "user";
    const hash = await bcrypt.hash(password, 12); // increased cost factor

    try {
      const clientIp = (req.headers["x-forwarded-for"] as string)?.split(",")[0].trim() || req.socket.remoteAddress || "";
      const result = stmts.createUser.run(email, hash, userRole, new Date().toISOString(), clientIp, "1.0");
      const userId = result.lastInsertRowid as number;
      // Security: rotate session on auth to prevent session fixation
      rotateSession(req, res, userId);
      const token = createAuthToken(userId);
      const user = stmts.getUserById.get(userId);
      res.json({ token, user });
    } catch {
      // Security: generic message — don't reveal if email is registered
      res.status(400).json({ error: "Registration failed. Check your data and try again." });
    }
  });

  app.post("/api/auth/login", async (req: any, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Email and password required" });

    const user = stmts.getUserByEmail.get(email) as UserRow | undefined;
    // Security: always run bcrypt compare (even on missing user) to prevent timing attacks
    const fakeHash = "$2a$12$invalidhashfortimingnormalization.000000000000000000000";
    const passwordMatch = await bcrypt.compare(password, user?.password_hash ?? fakeHash);

    if (!user || !passwordMatch) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    // Security: rotate session on login to prevent session fixation
    rotateSession(req, res, user.id);
    const token = createAuthToken(user.id);
    const safeUser = stmts.getUserById.get(user.id);
    res.json({ token, user: safeUser });
  });

  app.get("/api/auth/me", authenticate, (req: any, res) => {
    res.json({ user: req.user });
  });

  // ─── Input Validation Helpers ────────────────────────────────
  function parseId(val: unknown): number | null {
    const n = Number(val);
    return Number.isInteger(n) && n > 0 ? n : null;
  }
  // Parse req.params.id and send 400 if invalid; returns id or null
  function reqId(req: any, res: any, key = "id"): number | null {
    const id = parseId(req.params[key]);
    if (!id) res.status(400).json({ error: "Invalid id" });
    return id;
  }

  // ─── Manufacturer Routes ──────────────────────────────────────
  app.get("/api/manufacturers", readLimiter, (req, res) => {
    const { category } = req.query;
    if (category && (category === "entrance" || category === "interior")) {
      res.json(stmts.getManufacturersByCategory.all(category));
    } else {
      res.json(stmts.getManufacturers.all());
    }
  });

  // ─── Product Routes ───────────────────────────────────────────
  app.get("/api/products", readLimiter, (req, res) => {
    const { category, manufacturer, seller } = req.query;
    if (seller) {
      res.json(stmts.getProductsBySellerSlug.all(seller));
    } else if (category && manufacturer) {
      const mfr = stmts.getManufacturerBySlug.get(manufacturer) as ManufacturerRow | undefined;
      if (!mfr) return res.json([]);
      res.json(stmts.getProductsByCategoryAndManufacturer.all(category, mfr.id));
    } else if (category) {
      res.json(stmts.getProductsByCategory.all(category));
    } else {
      res.json(stmts.getProducts.all());
    }
  });

  app.get("/api/products/:id", readLimiter, optionalAuth, (req: any, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });
    const product = stmts.getProductById.get(id) as ProductRow | undefined;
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
  app.get("/api/quota", readLimiter, optionalAuth, (req: any, res) => {
    const user = req.user;
    if (user?.plan === "pro") {
      return res.json({ plan: "pro", used: 0, limit: null, remaining: null });
    }

    const used = countArViews(user, req.sessionId);
    const credits: number = user?.ar_credits ?? 0;
    const effectiveLimit = FREE_AR_LIMIT + credits;

    res.json({
      plan: user?.plan || "free",
      used,
      limit: effectiveLimit,
      remaining: Math.max(0, effectiveLimit - used),
      ar_credits: credits,
    });
  });

  app.post("/api/ar-view", optionalAuth, (req: any, res) => {
    // Security: validate model_id is a positive integer
    const modelId = parseId(req.body.model_id);
    if (!modelId) return res.status(400).json({ error: "model_id must be a positive integer" });

    // Security: verify product exists before consuming quota
    if (!stmts.checkProductActive.get(modelId)) return res.status(404).json({ error: "Product not found" });

    const user = req.user;

    // Pro users bypass quota
    if (user?.plan === "pro") {
      stmts.insertArView.run(req.sessionId, user.id, modelId);
      return res.json({ allowed: true, plan: "pro" });
    }

    const used = countArViews(user, req.sessionId);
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

    // Security: insert AFTER all checks pass — quota only consumed on success
    stmts.insertArView.run(req.sessionId, user?.id ?? null, modelId);
    res.json({
      allowed: true,
      plan: "free",
      used: used + 1,
      limit: effectiveLimit,
      remaining: effectiveLimit - used - 1,
    });
  });

  // ─── Seller API key ────────────────────────────────────────────
  app.get("/api/seller/api-key", authenticate, (req: any, res) => {
    if (req.user.role !== "seller" && req.user.role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }
    // Derive a per-seller deterministic API key from their id + JWT_SECRET
    const key = "dsar_live_" + createHmac("sha256", JWT_SECRET)
      .update(String(req.user.id))
      .digest("hex")
      .slice(0, 24);
    res.json({ api_key: key });
  });

  // ─── Meshy AI: photo → GLB pipeline (seller only) ─────────────
  // POST /api/seller/generate-3d { image_url } → { task_id }
  // GET  /api/seller/generate-3d/:task_id      → { status, model_url }
  const MESHY_API = "https://api.meshy.ai/openapi/v2";

  app.post("/api/seller/generate-3d", authenticate, async (req: any, res) => {
    if (req.user.role !== "seller" && req.user.role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }
    const meshyKey = process.env.MESHY_API_KEY;
    if (!meshyKey) return res.status(503).json({ error: "3D generation not configured" });

    const { image_url } = req.body;
    if (!image_url || typeof image_url !== "string") {
      return res.status(400).json({ error: "image_url required" });
    }

    try {
      const r = await fetch(`${MESHY_API}/image-to-3d`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${meshyKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ image_url, enable_pbr: true, should_remesh: true }),
      });
      const data = await r.json() as { result: string };
      res.json({ task_id: data.result });
    } catch {
      res.status(502).json({ error: "Meshy API unavailable" });
    }
  });

  app.get("/api/seller/generate-3d/:task_id", authenticate, async (req: any, res) => {
    if (req.user.role !== "seller" && req.user.role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }
    const meshyKey = process.env.MESHY_API_KEY;
    if (!meshyKey) return res.status(503).json({ error: "3D generation not configured" });

    try {
      const r = await fetch(`${MESHY_API}/image-to-3d/${req.params.task_id}`, {
        headers: { "Authorization": `Bearer ${meshyKey}` },
      });
      const data = await r.json() as { status: string; model_urls?: { glb: string } };
      res.json({ status: data.status, model_url: data.model_urls?.glb || null });
    } catch {
      res.status(502).json({ error: "Meshy API unavailable" });
    }
  });

  // ─── Referral Links (seller) ──────────────────────────────────
  app.post("/api/referrals", authenticate, (req: any, res) => {
    if (req.user.role !== "seller" && req.user.role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }
    const modelId = parseId(req.body.model_id);
    if (!modelId) return res.status(400).json({ error: "model_id required" });

    // Verify seller owns the product (prevent creating links for other sellers' products)
    const product = db.prepare(
      "SELECT id FROM products WHERE id = ? AND (seller_id = ? OR ? = 'admin') AND is_active = 1"
    ).get(modelId, req.user.id, req.user.role);
    if (!product) return res.status(404).json({ error: "Product not found" });

    const slug = `ref_${req.user.id}_${modelId}_${randomUUID().slice(0, 8)}`;
    const dp = Math.min(Math.max(Number(req.body.discount_percent) || 0, 0), 50);

    try {
      db.prepare("INSERT INTO referral_links (seller_id, model_id, slug, discount_percent) VALUES (?, ?, ?, ?)").run(req.user.id, modelId, slug, dp);
      res.json({ slug, url: `/model/${modelId}?ref=${slug}` });
    } catch {
      // Security: don't leak DB error details
      res.status(409).json({ error: "Could not create referral link" });
    }
  });

  // ─── Reviews ─────────────────────────────────────────────────
  app.get("/api/products/:id/reviews", readLimiter, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });
    const rows = db.prepare(`
      SELECT r.id, r.rating, r.text, r.ar_used, r.created_at,
             u.email as user_email
      FROM reviews r
      LEFT JOIN users u ON u.id = r.user_id
      WHERE r.product_id = ?
      ORDER BY r.created_at DESC
      LIMIT 50
    `).all(id);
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
    `).get(id) as ReviewStats;

    res.json({ reviews: masked, stats: { count: stats.count, avg: +(stats.avg || 0).toFixed(1), ar_count: stats.ar_count } });
  });

  app.post("/api/products/:id/reviews", reviewLimiter, optionalAuth, (req: any, res) => {
    const productId = parseId(req.params.id);
    if (!productId) return res.status(400).json({ error: "Invalid product id" });

    const { rating, text, ar_used } = req.body;
    // Security: strict integer validation for rating
    const ratingNum = Number.isInteger(Number(rating)) ? Number(rating) : 0;
    if (ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ error: "rating must be 1–5" });
    }
    // Security: sanitize and limit review text
    const sanitizedText = text ? String(text).replace(/<[^>]*>/g, "").trim().slice(0, 500) : null;

    if (!stmts.checkProductActive.get(productId)) return res.status(404).json({ error: "Product not found" });

    // One review per authenticated user, or per session for anonymous
    const existing = req.user
      ? stmts.checkReviewByUser.get(productId, req.user.id)
      : stmts.checkReviewBySession.get(productId, req.sessionId);

    if (existing) return res.status(409).json({ error: "already_reviewed" });

    const result = db.prepare(
      "INSERT INTO reviews (product_id, user_id, session_id, rating, text, ar_used) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(productId, req.user?.id ?? null, req.sessionId, ratingNum, sanitizedText, ar_used ? 1 : 0);

    res.json({ id: result.lastInsertRowid, ok: true });
  });

  // ─── Votes ───────────────────────────────────────────────────
  const voteLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 20, message: { error: "Too many votes" } });

  app.get("/api/votes", readLimiter, (req, res) => {
    const a = parseId(req.query.a);
    const b = parseId(req.query.b);
    if (!a || !b) return res.status(400).json({ error: "a and b must be positive integers" });
    const [minId, maxId] = [Math.min(a, b), Math.max(a, b)];
    res.json(getVoteCounts(minId, maxId));
  });

  app.post("/api/votes", voteLimiter, (req: any, res) => {
    const vA = parseId(req.body.a);
    const vB = parseId(req.body.b);
    const { choice } = req.body;
    if (!vA || !vB || vA === vB || !["a","b"].includes(String(choice))) {
      return res.status(400).json({ error: "Invalid vote parameters" });
    }
    const [minId, maxId] = [Math.min(vA, vB), Math.max(vA, vB)];
    const existing = db.prepare("SELECT id FROM votes WHERE product_a=? AND product_b=? AND session_id=?").get(minId, maxId, req.sessionId);
    if (existing) return res.status(409).json({ error: "already_voted" });
    db.prepare("INSERT INTO votes (product_a, product_b, choice, session_id) VALUES (?,?,?,?)").run(minId, maxId, choice, req.sessionId);
    res.json({ ok: true, ...getVoteCounts(minId, maxId) });
  });

  // ─── Referral Bonus ──────────────────────────────────────────
  // Security: require authentication + max 1 bonus per user per day (tracked in DB)
  const bonusLimiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000,
    max: 2, // per IP per day
    message: { error: "Bonus limit reached for today" },
  });
  app.post("/api/referral-bonus", bonusLimiter, authenticate, (req: any, res) => {
    const bonus = 5;
    const MAX_CREDITS = 50; // cap to prevent unlimited accumulation
    const user = req.user as SafeUserRow;

    if ((user.ar_credits ?? 0) >= MAX_CREDITS) {
      return res.status(400).json({ error: "Maximum bonus credits reached" });
    }

    // Atomic: check + insert + credit in one transaction to prevent race conditions
    const today = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD" UTC
    let claimed = false;
    db.transaction(() => {
      if (stmts.checkBonusToday.get(user.id, today)) { claimed = true; return; }
      stmts.insertBonusView.run(req.sessionId, user.id, -999);
      stmts.creditBonus.run(bonus, MAX_CREDITS, user.id);
    })();
    if (claimed) return res.status(409).json({ error: "Bonus already claimed today" });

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

  app.post("/api/admin/products/:id/toggle", requireAdmin, (req: any, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });
    const product = db.prepare("SELECT id FROM products WHERE id = ?").get(id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    const is_active = req.body.is_active ? 1 : 0;
    db.prepare("UPDATE products SET is_active = ? WHERE id = ?").run(is_active, id);
    // Audit log
    console.info(`[ADMIN] user=${req.user.id} toggled product=${id} is_active=${is_active}`);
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
      message: "Оплата временно недоступна. Свяжитесь: pay@argentum.by",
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
    console.log(`ARGentum server running at http://localhost:${PORT}`);
  });
}

startServer();
