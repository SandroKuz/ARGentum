import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { toast } from "../hooks/useToast";
import { getSellerInquiries, convertInquiry, type SellerInquiry } from "../lib/api";

/**
 * InquiriesPage — входящие заявки продавца (CRM-lite).
 * Закрывает 3-ю стадию воронки: продавец отмечает «✓ Продано», когда сделка
 * закрыта (покупка офлайн — авто-трекинг невозможен). Light-premium shell.
 */
export function InquiriesPage() {
  useAuthGuard(["seller","admin"]);
  const [params] = useSearchParams();
  const backTo = params.get("from") === "admin" ? "/admin" : "/dashboard";
  const [items, setItems] = useState<SellerInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    getSellerInquiries()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  const toggle = async (inq: SellerInquiry) => {
    const next = !inq.converted;
    setBusyId(inq.id);
    // Optimistic update
    setItems(list => list.map(i => i.id === inq.id ? { ...i, converted: next ? 1 : 0 } : i));
    try {
      await convertInquiry(inq.id, next);
      toast.success(next ? "Отмечено как проданное" : "Отметка снята", next ? "✓" : "↩");
    } catch {
      setItems(list => list.map(i => i.id === inq.id ? { ...i, converted: next ? 0 : 1 } : i));
      toast.error("Не удалось сохранить. Попробуйте позже.");
    } finally {
      setBusyId(null);
    }
  };

  const soldCount = items.filter(i => i.converted).length;

  return (
    <div className="page inq-page sr sr-cab">
      <MetaTags title="Заявки — ARdesign" description="Входящие заявки покупателей" />
      <header className="page-header">
        <Link to={backTo} className="back-btn" aria-label="Назад">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Заявки</h1>
        <div style={{ width: 44 }} />
      </header>

      <div className="page-body inq-body">
        {!loading && items.length > 0 && (
          <div className="inq-summary-bar">
            <div className="inq-kpi">
              <span className="inq-kpi-num">{items.length}</span>
              <span className="inq-kpi-label">всего заявок</span>
            </div>
            <div className="inq-kpi-sep" />
            <div className="inq-kpi">
              <span className="inq-kpi-num inq-kpi-num--sold">{soldCount}</span>
              <span className="inq-kpi-label">продано</span>
            </div>
            <div className="inq-kpi-sep" />
            <div className="inq-kpi">
              <span className="inq-kpi-num">{items.length - soldCount}</span>
              <span className="inq-kpi-label">ожидают</span>
            </div>
          </div>
        )}

        {loading ? (
          <div className="inq-list">
            {[1, 2, 3].map(i => <div key={i} className="inq-card inq-card--skeleton" />)}
          </div>
        ) : items.length === 0 ? (
          <div className="inq-empty">
            <div className="inq-empty-icon" aria-hidden>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22 6 12 13 2 6" />
              </svg>
            </div>
            <p className="inq-empty-title">Заявок пока нет</p>
            <p className="inq-empty-sub">
              Когда покупатель нажмёт «Купить» на вашем товаре, заявка появится здесь.
              Делитесь реферальными ссылками, чтобы привлечь больше людей.
            </p>
            <Link to="/referrals" className="inq-empty-cta">Создать реферальную ссылку →</Link>
          </div>
        ) : (
          <div className="inq-list">
            {items.map(inq => (
              <div key={inq.id} className={`inq-card ${inq.converted ? "inq-card--sold" : ""}`}>
                <div className="inq-card-main">
                  <p className="inq-card-buyer">{inq.buyer_name}</p>
                  <a className="inq-card-contact" href={contactHref(inq.buyer_contact)}>{inq.buyer_contact}</a>
                  {inq.message && <p className="inq-card-message">«{inq.message}»</p>}
                  <p className="inq-card-meta">
                    {inq.product_name ?? "Товар удалён"} · {formatDate(inq.created_at)}
                  </p>
                </div>
                <button
                  className={`inq-sold-btn ${inq.converted ? "is-sold" : ""}`}
                  onClick={() => toggle(inq)}
                  disabled={busyId === inq.id}
                  aria-pressed={!!inq.converted}
                >
                  {inq.converted ? "Продано" : "Отметить продано"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Превращаем контакт в кликабельную ссылку: телефон → tel:, email → mailto:. */
function contactHref(contact: string): string {
  const c = contact.trim();
  if (/^[+\d][\d\s()-]{5,}$/.test(c)) return `tel:${c.replace(/[\s()-]/g, "")}`;
  if (/^.+@.+\..+$/.test(c)) return `mailto:${c}`;
  return "#";
}

function formatDate(iso: string): string {
  const d = new Date(iso.replace(" ", "T") + (iso.includes("Z") ? "" : "Z"));
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("ru-RU", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
