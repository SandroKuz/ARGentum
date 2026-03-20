import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { getManufacturers } from "../lib/api";
import type { Manufacturer, DoorCategory } from "../types";

const CATEGORY_LABELS: Record<string, string> = {
  entrance: "Входные двери",
  interior: "Межкомнатные двери",
};

export function ManufacturerPage() {
  const { category } = useParams<{ category: string }>();
  const navigate = useNavigate();
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (category !== "entrance" && category !== "interior") {
      navigate("/", { replace: true });
      return;
    }
    setLoading(true);
    getManufacturers(category).then(m => {
      setManufacturers(m);
      setLoading(false);
    });
  }, [category, navigate]);

  const title = CATEGORY_LABELS[category || ""] || "Двери";

  return (
    <div className="page catalog-page">
      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">{title}</h1>
        <div style={{ width: 40 }} />
      </header>

      <main className="page-body">
        <p className="section-label">Выберите производителя</p>

        {loading ? (
          <div className="loading-spinner" />
        ) : manufacturers.length === 0 ? (
          <p className="empty-state">Производители скоро появятся</p>
        ) : (
          <div className="mfr-grid">
            {manufacturers.map(m => (
              <Link
                key={m.id}
                to={`/doors/${category}/${m.slug}`}
                className="mfr-card"
              >
                {m.logo_url ? (
                  <img src={m.logo_url} alt={m.name} className="mfr-logo" />
                ) : (
                  <div className="mfr-avatar">{m.name[0]}</div>
                )}
                <span className="mfr-name">{m.name}</span>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
