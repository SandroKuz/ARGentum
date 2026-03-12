import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import Database from "better-sqlite3";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "super-secret-key-for-cis-market";

async function startServer() {
  const app = express();
  const PORT = 3000;
  const db = new Database("database.db");

  // Security Middleware
  app.use(helmet({
    contentSecurityPolicy: false, // Allow model-viewer and external assets
  }));
  
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: "Too many requests from this IP, please try again later."
  });
  app.use("/api/", limiter);

  // Initialize DB with Auth and Variants
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'buyer'
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      model_url TEXT NOT NULL,
      thumbnail_url TEXT,
      price REAL,
      category TEXT DEFAULT 'doors',
      seller_id INTEGER,
      FOREIGN KEY(seller_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER,
      name TEXT NOT NULL,
      color_hex TEXT,
      texture_url TEXT,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS saved_items (
      user_id INTEGER,
      product_id INTEGER,
      PRIMARY KEY(user_id, product_id),
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    );
  `);

  // Seed data if empty
  const rowCount = db.prepare("SELECT count(*) as count FROM products").get() as { count: number };
  if (rowCount.count === 0) {
    const seller = db.prepare("INSERT INTO users (email, password, role) VALUES (?, ?, ?)").run("admin@ardesign.by", "$2a$10$6f.O.A.S.T.E.R.B.Y.S.E.C.U.R.E", "seller");
    
    const product = db.prepare("INSERT INTO products (name, description, model_url, thumbnail_url, price, seller_id) VALUES (?, ?, ?, ?, ?, ?)")
      .run(
        "Premium Oak Door", 
        "Элитная дверь из массива дуба с итальянской фурнитурой.", 
        "https://modelviewer.dev/shared-assets/models/Astronaut.glb", 
        "https://picsum.photos/seed/door-premium/800/1200",
        1250.00,
        seller.lastInsertRowid
      );

    db.prepare("INSERT INTO variants (product_id, name, color_hex) VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)")
      .run(product.lastInsertRowid, "Натуральный дуб", "#b58b5f", product.lastInsertRowid, "Белый ясень", "#f5f5f5", product.lastInsertRowid, "Венге", "#2d1b0f");
  }
  const authenticate = (req: any, res: any, next: any) => {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ error: "Unauthorized" });
    try {
      req.user = jwt.verify(token, JWT_SECRET);
      next();
    } catch (e) {
      res.status(401).json({ error: "Invalid token" });
    }
  };

  // Auth Routes
  app.get("/api/auth/me", authenticate, (req: any, res) => {
    res.json({ user: req.user });
  });

  app.post("/api/auth/register", async (req, res) => {
    const { email, password, role } = req.body;
    const hashed = await bcrypt.hash(password, 10);
    try {
      const result = db.prepare("INSERT INTO users (email, password, role) VALUES (?, ?, ?)").run(email, hashed, role || 'buyer');
      const token = jwt.sign({ id: result.lastInsertRowid, email, role }, JWT_SECRET);
      res.json({ token, user: { email, role } });
    } catch (e) {
      res.status(400).json({ error: "Email already exists" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
    if (user && await bcrypt.compare(password, user.password)) {
      const token = jwt.sign({ id: user.id, email, role: user.role }, JWT_SECRET);
      res.json({ token, user: { email, role: user.role } });
    } else {
      res.status(401).json({ error: "Invalid credentials" });
    }
  });

  // Product Routes
  app.get("/api/products", (req, res) => {
    const { sellerId, category } = req.query;
    let query = `
      SELECT p.*, GROUP_CONCAT(v.name || ':' || v.color_hex) as variants_list
      FROM products p
      LEFT JOIN variants v ON p.id = v.product_id
    `;
    const params: any[] = [];
    const conditions: string[] = [];
    
    if (sellerId) {
      conditions.push("p.seller_id = ?");
      params.push(sellerId);
    }

    if (category && category !== 'all') {
      conditions.push("p.category = ?");
      params.push(category);
    }
    
    if (conditions.length > 0) {
      query += " WHERE " + conditions.join(" AND ");
    }
    
    query += " GROUP BY p.id";
    
    const products = db.prepare(query).all(...params);
    res.json(products);
  });

  app.post("/api/products", authenticate, (req: any, res) => {
    if (req.user.role !== 'seller') return res.status(403).json({ error: "Only sellers can upload" });
    const { name, description, model_url, thumbnail_url, price, category } = req.body;
    const result = db.prepare("INSERT INTO products (name, description, model_url, thumbnail_url, price, category, seller_id) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(name, description, model_url, thumbnail_url, price, category || 'doors', req.user.id);
    res.json({ id: result.lastInsertRowid });
  });

  // Favorites
  app.post("/api/favorites/:id", authenticate, (req: any, res) => {
    try {
      db.prepare("INSERT INTO saved_items (user_id, product_id) VALUES (?, ?)").run(req.user.id, req.params.id);
      res.json({ success: true });
    } catch (e) {
      res.status(400).json({ error: "Already saved" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(process.cwd(), "dist/index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 DesignAR Universal Server running at http://localhost:${PORT}`);
  });
}

startServer();
