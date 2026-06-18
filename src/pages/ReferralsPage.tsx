import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { getReferralLinks, createReferralLink, deleteReferralLink, getMyProducts } from "../lib/api";
import { toast } from "../hooks/useToast";
import type { ReferralLink, SellerProduct } from "../lib/api";

/**
 * ReferralsPage v2 — premium link generator (editorial + Stripe Atlas).
 * Hero с display-числом активных ссылок + summary clicks. Form card —
 * glass-soft с visual product preview. Список ссылок — premium rows
 * (product thumb + URL pill + click stats + copy/delete actions).
 */
export function ReferralsPage() {
  useAuthGuard(["seller","admin"]);
  const [links, setLinks] = useState<ReferralLink[]>([]);
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<number | "">("");
  const [discount, setDiscount] = useState("0");
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    // Грузим параллельно, но НЕ всё-или-ничего: одна неудача (напр. admin
    // без my-products) не должна крашить страницу — каждый источник
    // самостоятельно отдаёт пустой массив на 4xx.
    Promise.allSettled([getReferralLinks(), getMyProducts()])
      .then(([linksRes, prodRes]) => {
        if (linksRes.status === "fulfilled") setLinks(linksRes.value);
        if (prodRes.status === "fulfilled") setProducts(prodRes.value.filter(p => p.is_active));
        // Toast только на сетевой/5xx сбой ОБОИХ источников.
        const bothFailed = linksRes.status === "rejected" && prodRes.status === "rejected";
        if (bothFailed) toast.error("Не удалось загрузить данные. Проверьте интернет.");
      })
      .finally(() => setLoading(false));
  }, []);

  const totalClicks = useMemo(() => links.reduce((s, l) => s + (l.clicks ?? 0), 0), [links]);
  const activeCount = useMemo(() => links.filter(l => l.is_active).length, [links]);
  const selectedProductData = useMemo(
    () => products.find(p => p.id === Number(selectedProduct)),
    [products, selectedProduct],
  );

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
        product_name: selectedProductData?.name ?? "",
        thumbnail_url: selectedProductData?.thumbnail_url ?? null,
      }, ...prev]);
      setSelectedProduct(""); setDiscount("0");
    } catch { toast.error("Не удалось создать ссылку"); }
    finally { setCreating(false); }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteReferralLink(id);
      setLinks(prev => prev.filter(l => l.id !== id));
      toast.info("Ссылка деактивирована");
    } catch { toast.error("Ошибка"); }
  };

  const downloadQR = async (link: ReferralLink) => {
    const url = `${window.location.origin}/model/${link.product_id}?ref=${link.slug}`;
    try {
      const QR = await import("qrcode");
      // High-resolution PNG (800×800) с белыми полями + coral foreground.
      // Размер достаточный для печати ценника А5 / витрины.
      const dataUrl = await QR.toDataURL(url, {
        width: 800, margin: 2,
        color: { dark: "#06080F", light: "#FFFFFF" },
        errorCorrectionLevel: "H", // выдерживает износ при печати
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `ardesign-qr-${(link.product_name ?? "product").replace(/[^a-z0-9а-я]+/gi, "-").slice(0, 40)}.png`;
      a.click();
      toast.success("QR-код скачан — печатайте на витрине");
    } catch {
      toast.error("Не удалось сгенерировать QR");
    }
  };

  const copyLink = (link: ReferralLink) => {
    const url = `${window.location.origin}/model/${link.product_id}?ref=${link.slug}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedId(link.id);
      setTimeout(() => setCopiedId(null), 1800);
    });
  };

  return (
    <div className="page dash-page seller-bright">
      <MetaTags title="Реферальные ссылки — ARdesign" description="Делитесь ссылками на товары — покупатель открывает в AR" />

      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Реферальные ссылки</h1>
        <div style={{ width: 44 }} />
      </header>

      <div className="page-body ref-body">
        {/* Hero — display numbers + lead copy */}
        <section className="ref-hero">
          <p className="ref-eyebrow">Реферальная программа</p>
          <h2 className="ref-display">
            <span className="ref-display-num">{activeCount}</span>
            <span className="ref-display-word">
              {decline(activeCount, ["активная ссылка", "активные ссылки", "активных ссылок"])}
            </span>
          </h2>
          <p className="ref-lead">
            Покупатель открывает товар сразу в AR — без поиска по каталогу.
            Каждый клик считается, конверсия растёт.
          </p>
          {totalClicks > 0 && (
            <div className="ref-hero-stats">
              <span className="ref-hero-stat">
                <span className="ref-hero-stat-num">{totalClicks.toLocaleString("ru-RU")}</span>
                <span className="ref-hero-stat-label">переходов всего</span>
              </span>
            </div>
          )}
        </section>

        {/* Create card */}
        <section className="ref-create">
          <header className="ref-create-head">
            <h3 className="ref-create-title">Создать новую ссылку</h3>
            <p className="ref-create-sub">Выберите товар и опциональную скидку. Ссылку можно скопировать и отправить покупателю.</p>
          </header>

          <div className="ref-create-grid">
            <label className="imp-field">
              <span className="imp-field-label">Товар</span>
              <div className="imp-select-wrap">
                <select
                  className="imp-input"
                  value={selectedProduct}
                  onChange={e => setSelectedProduct(e.target.value === "" ? "" : Number(e.target.value))}
                  disabled={loading || products.length === 0}
                >
                  <option value="">{products.length === 0 ? "Нет товаров" : "Выберите товар"}</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <svg className="imp-select-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </div>
            </label>
            <label className="imp-field">
              <span className="imp-field-label">Скидка, %</span>
              <input className="imp-input" type="number" min={0} max={100} value={discount}
                onChange={e => setDiscount(e.target.value)} placeholder="0" />
            </label>
          </div>

          {/* Visual preview когда товар выбран — мгновенный feedback */}
          {selectedProductData && (
            <div className="ref-preview">
              {selectedProductData.thumbnail_url
                ? <img src={selectedProductData.thumbnail_url} alt="" className="ref-preview-img" />
                : <div className="ref-preview-img ref-preview-img--empty" />}
              <div className="ref-preview-info">
                <p className="ref-preview-name">{selectedProductData.name}</p>
                <p className="ref-preview-sub">→ откроется в AR при переходе по ссылке</p>
              </div>
            </div>
          )}

          <button className="imp-cta imp-cta--full"
            disabled={!selectedProduct || creating} onClick={handleCreate}>
            {creating ? "Создаём…" : "Создать ссылку"}
          </button>
        </section>

        {/* Links list */}
        {loading ? (
          <div className="ref-list">
            {[1, 2, 3].map(i => <div key={i} className="ref-row ref-row--skel" />)}
          </div>
        ) : links.length === 0 ? (
          <div className="ref-empty">
            <div className="ref-empty-mark" aria-hidden>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.72" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.72-1.72" />
              </svg>
            </div>
            <p className="ref-empty-title">Пока нет реферальных ссылок</p>
            <p className="ref-empty-sub">Создайте первую выше — отправьте клиенту и считайте переходы.</p>
          </div>
        ) : (
          <section className="ref-list">
            <header className="ref-list-head">
              <h3 className="ref-list-title">Ваши ссылки</h3>
              <span className="ref-list-count">{links.length}</span>
            </header>
            {links.map(link => (
              <div key={link.id} className={`ref-row ${!link.is_active ? "ref-row--off" : ""}`}>
                {link.thumbnail_url
                  ? <img className="ref-row-thumb" src={link.thumbnail_url} alt="" />
                  : <div className="ref-row-thumb ref-row-thumb--empty" />}
                <div className="ref-row-main">
                  <p className="ref-row-product">{link.product_name}</p>
                  <p className="ref-row-url"><span className="ref-row-url-host">ardesign.by</span>/model/{link.product_id}?ref={link.slug}</p>
                  <div className="ref-row-meta">
                    {link.discount_percent > 0 && (
                      <span className="ref-chip ref-chip--coral">−{link.discount_percent}%</span>
                    )}
                    <span className="ref-chip">{link.clicks} {decline(link.clicks, ["переход", "перехода", "переходов"])}</span>
                  </div>
                </div>
                <div className="ref-row-actions">
                  <button
                    className="ref-act"
                    onClick={() => downloadQR(link)}
                    aria-label="Скачать QR-код"
                    title="QR для печати (витрина, ценник)"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" />
                      <path d="M14 14h3v3M21 14v3M14 21h3M21 21v-3"/>
                    </svg>
                  </button>
                  <button
                    className={`ref-act ${copiedId === link.id ? "ref-act--ok" : ""}`}
                    onClick={() => copyLink(link)}
                    aria-label="Скопировать ссылку"
                  >
                    {copiedId === link.id ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                    )}
                  </button>
                  {link.is_active && (
                    <button className="ref-act ref-act--ghost" onClick={() => handleDelete(link.id)} aria-label="Деактивировать">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

function decline(n: number, forms: [string, string, string]): string {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 14) return forms[2];
  if (mod10 === 1) return forms[0];
  if (mod10 >= 2 && mod10 <= 4) return forms[1];
  return forms[2];
}
