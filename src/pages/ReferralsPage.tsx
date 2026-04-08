import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { getReferralLinks, createReferralLink, deleteReferralLink, getMyProducts } from "../lib/api";
import { toast } from "../hooks/useToast";
import type { ReferralLink, SellerProduct } from "../lib/api";

export function ReferralsPage() {
  useAuthGuard();
  const [links, setLinks] = useState<ReferralLink[]>([]);
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<number | "">("");
  const [discount, setDiscount] = useState("0");
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([getReferralLinks(), getMyProducts()])
      .then(([ls, ps]) => { setLinks(ls); setProducts(ps.filter(p => p.is_active)); })
      .catch(() => toast.error("Ошибка загрузки"))
      .finally(() => setLoading(false));
  }, []);

  const handleCreate = async () => {
    if (!selectedProduct) return;
    setCreating(true);
    try {
      const result = await createReferralLink(Number(selectedProduct), Number(discount) || 0);
      toast.success("Ссылка создана");
      setLinks(prev => [{
        id: result.id, slug: result.slug, discount_percent: Number(discount) || 0,
        is_active: 1, created_at: new Date().toISOString(),
        product_id: Number(selectedProduct), clicks: 0,
        product_name: products.find(p => p.id === Number(selectedProduct))?.name ?? "",
        thumbnail_url: products.find(p => p.id === Number(selectedProduct))?.thumbnail_url ?? null,
      }, ...prev]);
      setSelectedProduct("");
      setDiscount("0");
    } catch {
      toast.error("Не удалось создать ссылку");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteReferralLink(id);
      setLinks(prev => prev.filter(l => l.id !== id));
      toast.info("Ссылка деактивирована");
    } catch {
      toast.error("Ошибка");
    }
  };

  const copyLink = (link: ReferralLink) => {
    const product = products.find(p => p.id === link.product_id);
    if (!product) return;
    const origin = window.location.origin;
    const url = `${origin}/model/${link.product_id}?ref=${link.slug}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedId(link.id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  return (
    <div className="page dash-page">
      <MetaTags title="Реферальные ссылки" description="Управляйте реферальными ссылками на ваши товары" />

      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Рефералы</h1>
      </header>

      <div className="page-body" style={{ padding: "16px" }}>
        {/* Create new link */}
        <div className="ref-create-card">
          <h2 className="ref-section-title">Новая ссылка</h2>
          <p className="ref-section-desc">Поделитесь ссылкой — покупатель откроет товар сразу в AR</p>
          <div className="ref-create-form">
            <div className="select-wrap" style={{ flex: 1 }}>
              <select
                className="mfr-select"
                value={selectedProduct}
                onChange={e => setSelectedProduct(e.target.value === "" ? "" : Number(e.target.value))}
                disabled={loading || products.length === 0}
              >
                <option value="">Выберите товар</option>
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </div>
            <input
              className="input ref-discount-input"
              type="number"
              placeholder="Скидка %"
              min={0} max={100}
              value={discount}
              onChange={e => setDiscount(e.target.value)}
              style={{ width: 90 }}
            />
            <button
              className="btn-primary"
              disabled={!selectedProduct || creating}
              onClick={handleCreate}
              style={{ flexShrink: 0 }}
            >
              {creating ? "..." : "Создать"}
            </button>
          </div>
        </div>

        {/* Links list */}
        {loading ? (
          <div style={{ textAlign: "center", padding: "40px 0", color: "#8e8e93" }}>Загрузка...</div>
        ) : links.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 32 }}>
            <p style={{ fontSize: 36, marginBottom: 8 }}>🔗</p>
            <p>Реферальных ссылок пока нет</p>
            <p style={{ fontSize: 13, color: "#8e8e93", marginTop: 4 }}>Создайте первую выше</p>
          </div>
        ) : (
          <div className="ref-list">
            {links.map(link => (
              <div key={link.id} className={`ref-card ${!link.is_active ? "ref-card-inactive" : ""}`}>
                {link.thumbnail_url && (
                  <img className="ref-thumb" src={link.thumbnail_url} alt={link.product_name} />
                )}
                <div className="ref-info">
                  <p className="ref-product-name">{link.product_name}</p>
                  <div className="ref-meta">
                    {link.discount_percent > 0 && (
                      <span className="ref-badge ref-badge-discount">−{link.discount_percent}%</span>
                    )}
                    <span className="ref-badge ref-badge-clicks">{link.clicks} кликов</span>
                    <span className="ref-slug">/{link.slug}</span>
                  </div>
                </div>
                <div className="ref-actions">
                  <button
                    className={`ref-copy-btn ${copiedId === link.id ? "ref-copy-btn-done" : ""}`}
                    onClick={() => copyLink(link)}
                    title="Скопировать ссылку"
                  >
                    {copiedId === link.id ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                    )}
                  </button>
                  {link.is_active ? (
                    <button className="ref-delete-btn" onClick={() => handleDelete(link.id)} title="Деактивировать">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  ) : (
                    <span style={{ fontSize: 11, color: "#aeaeb2" }}>Неактивна</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
