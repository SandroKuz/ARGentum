import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { getProducts } from "../lib/api";
import type { Product } from "../types";

export function CatalogPage() {
  const { category, manufacturer } = useParams<{ category: string; manufacturer: string }>();
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!category || !manufacturer) {
      navigate("/", { replace: true });
      return;
    }
    setLoading(true);
    getProducts(category, manufacturer).then(p => {
      setProducts(p);
      setLoading(false);
    });
  }, [category, manufacturer, navigate]);

  const formatPrice = (p: number) => p.toLocaleString("ru-RU") + " BYN";

  return (
    <div className="page catalog-page">
      <header className="page-header">
        <Link to={`/doors/${category}`} className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">{manufacturer}</h1>
        <div style={{ width: 40 }} />
      </header>

      <main className="page-body">
        {loading ? (
          <div className="loading-spinner" />
        ) : products.length === 0 ? (
          <p className="empty-state">Модели скоро появятся</p>
        ) : (
          <div className="product-grid">
            {products.map(p => (
              <Link key={p.id} to={`/model/${p.id}`} className="product-card">
                <div className="product-thumb">
                  {/* @ts-ignore */}
                  <model-viewer
                    src={p.model_url}
                    auto-rotate
                    camera-controls
                    interaction-prompt="none"
                    style={{ width: "100%", height: "100%", backgroundColor: "transparent" }}
                  />
                </div>
                <div className="product-info">
                  <span className="product-name">{p.name}</span>
                  <span className="product-price">{formatPrice(p.price)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
