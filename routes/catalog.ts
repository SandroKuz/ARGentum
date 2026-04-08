import { Router } from "express";
import type { RouteDeps, AuthRequest, ProductRow, ManufacturerRow, ReferralRow } from "./_types.js";

export function catalogRouter({ db, stmts, optionalAuth, parseId }: RouteDeps) {
  const router = Router();

  // GET /api/manufacturers?category=entrance
  router.get("/manufacturers", (req, res) => {
    const { category } = req.query;
    if (category === "entrance" || category === "interior") {
      res.json(stmts.getManufacturersByCategory.all(category));
    } else {
      res.json(stmts.getManufacturers.all());
    }
  });

  // GET /api/products?category=&manufacturer=&seller=
  router.get("/products", (req, res) => {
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

  // GET /api/products/:id?ref=
  router.get("/products/:id", optionalAuth, (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });

    const product = stmts.getProductById.get(id) as ProductRow | undefined;
    if (!product) return res.status(404).json({ error: "Product not found" });

    const { ref } = req.query;
    let discount = null;
    if (ref) {
      const refLink = stmts.getReferralBySlug.get(ref) as ReferralRow | undefined;
      if (refLink && refLink.model_id === product.id) {
        discount = { percent: refLink.discount_percent, seller_email: refLink.seller_email };
        db.prepare("UPDATE sessions SET ref_seller_id = ? WHERE id = ?").run(refLink.seller_id, req.sessionId);
      }
    }

    res.json({ product, discount });
  });

  return router;
}
