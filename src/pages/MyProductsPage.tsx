import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { EmptyState } from "../components/EmptyState";
import { SellerColorManager } from "../components/SellerColorManager";
import { getMyProducts, updateMyProduct, deleteMyProduct, isApiError } from "../lib/api";
import { toast } from "../hooks/useToast";
import { CATEGORY_SHORT_LABELS as CATEGORY_LABELS } from "../lib/categories";
import type { SellerProduct } from "../lib/api";

export function MyProductsPage() {
  useAuthGuard(["seller","admin"]);
  const navigate = useNavigate();
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  // Переключатель вида: «сетка» (карточки) ⇄ «список» (компактные строки).
  const [view, setView] = useState<"grid" | "list">(() => (
    (typeof localStorage !== "undefined" && (localStorage.getItem("mp_view") as "grid" | "list" | null)) || "grid"
  ));
  useEffect(() => { try { localStorage.setItem("mp_view", view); } catch { /* noop */ } }, [view]);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = () =>
    getMyProducts()
      .then(ps => { setProducts(ps); setLoading(false); })
      .catch((e: unknown) => {
        // 401 (не авторизован) и 403 (admin без role=seller) — нормальный empty-state, не error-toast.
        // 5xx / network — реальная ошибка.
        setProducts([]); setLoading(false);
        if (isApiError(e) && e.status >= 500) toast.error("Не удалось загрузить товары");
      });

  useEffect(() => {
    void load();
  }, []);

  // Poll every 12s while any product is still generating a 3D model.
  useEffect(() => {
    const hasPending = products.some(p => p.model_url?.startsWith("pending:"));
    if (hasPending && !pollRef.current) {
      pollRef.current = setInterval(() => void load(), 12_000);
    } else if (!hasPending && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    };
  }, [products]);

  const startEdit = (p: SellerProduct) => {
    setEditingId(p.id);
    setEditName(p.name);
  };

  const saveEdit = async (id: number) => {
    setSaving(true);
    try {
      await updateMyProduct(id, { name: editName.trim() });
      setProducts(ps => ps.map(p => p.id === id ? { ...p, name: editName.trim() } : p));
      setEditingId(null);
      toast.success("Сохранено");
    } catch {
      toast.error("Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: SellerProduct) => {
    try {
      await updateMyProduct(p.id, { is_active: !p.is_active });
      setProducts(ps => ps.map(x => x.id === p.id ? { ...x, is_active: x.is_active ? 0 : 1 } : x));
      toast.success(p.is_active ? "Скрыт из каталога" : "Опубликован в каталоге");
    } catch {
      toast.error("Ошибка");
    }
  };

  const confirmAndDelete = async (id: number) => {
    try {
      await deleteMyProduct(id);
      setProducts(ps => ps.filter(p => p.id !== id));
      setConfirmDelete(null);
      toast.success("Товар удалён");
    } catch {
      toast.error("Ошибка удаления");
    }
  };

  const active = products.filter(p => p.is_active);
  const hidden = products.filter(p => !p.is_active);

  return (
    <div className="page my-products-page my-products-page--luxe">
      <MetaTags title="Мои товары — ARdesign" description="Управление вашими AR-товарами" />
      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Мои товары</h1>
        <div className="my-products-header-actions">
          <div className="mp-view-toggle" role="group" aria-label="Вид списка">
            <button
              type="button"
              className={`mp-view-btn ${view === "grid" ? "mp-view-btn--on" : ""}`}
              onClick={() => setView("grid")}
              aria-label="Сетка"
              aria-pressed={view === "grid"}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" />
              </svg>
            </button>
            <button
              type="button"
              className={`mp-view-btn ${view === "list" ? "mp-view-btn--on" : ""}`}
              onClick={() => setView("list")}
              aria-label="Список"
              aria-pressed={view === "list"}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="20" y2="18" />
              </svg>
            </button>
          </div>
          <Link to="/add-product" className="icon-btn" aria-label="Добавить товар">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </Link>
        </div>
      </header>

      <main className="my-products-body">
        {loading && <div className="loading-spinner" style={{ margin: "40px auto" }} />}

        {!loading && products.length === 0 && (
          <EmptyState
            title="Нет товаров"
            sub="Добавьте первый товар с AI 3D-моделью"
            ctaHref="/add-product"
            ctaLabel="Добавить товар"
          />
        )}

        {!loading && active.length > 0 && (
          <section className="my-products-section">
            <h2 className="my-products-section-title">Опубликованы ({active.length})</h2>
            <div className={`my-products-list my-products-list--${view}`}>
              {active.map(p => (
                <ProductCard
                  key={p.id}
                  product={p}
                  isEditing={editingId === p.id}
                  editName={editName}
                  saving={saving}
                  onEditName={setEditName}
                  onStartEdit={() => startEdit(p)}
                  onSave={() => saveEdit(p.id)}
                  onCancel={() => setEditingId(null)}
                  onToggle={() => toggleActive(p)}
                  onDelete={() => setConfirmDelete(p.id)}
                  onView={() => navigate(`/model/${p.id}`)}
                  confirmingDelete={confirmDelete === p.id}
                  onConfirmDelete={() => confirmAndDelete(p.id)}
                  onCancelDelete={() => setConfirmDelete(null)}
                />
              ))}
            </div>
          </section>
        )}

        {!loading && hidden.length > 0 && (
          <section className="my-products-section">
            <h2 className="my-products-section-title my-products-section-title--hidden">Скрытые ({hidden.length})</h2>
            <div className={`my-products-list my-products-list--${view}`}>
              {hidden.map(p => (
                <ProductCard
                  key={p.id}
                  product={p}
                  isEditing={editingId === p.id}
                  editName={editName}
                  saving={saving}
                  onEditName={setEditName}
                  onStartEdit={() => startEdit(p)}
                  onSave={() => saveEdit(p.id)}
                  onCancel={() => setEditingId(null)}
                  onToggle={() => toggleActive(p)}
                  onDelete={() => setConfirmDelete(p.id)}
                  onView={() => navigate(`/model/${p.id}`)}
                  confirmingDelete={confirmDelete === p.id}
                  onConfirmDelete={() => confirmAndDelete(p.id)}
                  onCancelDelete={() => setConfirmDelete(null)}
                />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

interface CardProps {
  product: SellerProduct;
  isEditing: boolean; editName: string; saving: boolean;
  onEditName: (v: string) => void;
  onStartEdit: () => void; onSave: () => void; onCancel: () => void;
  onToggle: () => void; onDelete: () => void; onView: () => void;
  confirmingDelete: boolean; onConfirmDelete: () => void; onCancelDelete: () => void;
}

function ProductCard({ product: p, isEditing, editName, saving,
  onEditName, onStartEdit, onSave, onCancel,
  onToggle, onDelete, onView,
  confirmingDelete, onConfirmDelete, onCancelDelete,
}: CardProps) {
  return (
    <div className={`my-product-card ${!p.is_active ? "my-product-card--hidden" : ""}`}>
      <div className="my-product-thumb-wrap" onClick={onView}>
        {p.thumbnail_url
          ? <img src={p.thumbnail_url} alt={p.name} className="my-product-thumb" />
          : <div className="my-product-thumb-placeholder">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="rgba(232,236,245,.22)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="2" width="18" height="20" rx="2" /><path d="M9 22V2" /><circle cx="15" cy="12" r="1" />
              </svg>
            </div>
        }
        {p.model_url?.startsWith("pending:")
          ? <div className="my-product-ar-badge my-product-ar-badge--pending">
              <span className="my-product-ar-spinner" />
            </div>
          : p.model_url
            ? <div className="my-product-ar-badge">3D</div>
            : null
        }
      </div>

      <div className="my-product-body">
        {isEditing ? (
          <div className="my-product-edit-form">
            <input className="input" value={editName} onChange={e => onEditName(e.target.value)}
              placeholder="Название" autoFocus />
            <div className="my-product-edit-actions">
              <button className="btn-primary my-product-save-btn" onClick={onSave} disabled={saving}>
                {saving ? "..." : "Сохранить"}
              </button>
              <button className="btn-ghost" onClick={onCancel}>Отмена</button>
            </div>
          </div>
        ) : (
          <>
            <p className="my-product-name">{p.name}</p>
            <div className="my-product-meta">
              <span className="my-product-views">{p.ar_views} AR</span>
              <span className={`my-product-cat my-product-cat--${p.category}`}>
                {CATEGORY_LABELS[p.category] ?? p.category}
              </span>
            </div>
            <div className="my-product-actions">
              <button className="my-product-btn" onClick={onView} title="Просмотр AR">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                </svg>
              </button>
              <button className="my-product-btn" onClick={onStartEdit} title="Редактировать">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              </button>
              <button
                className={`my-product-btn ${p.is_active ? "" : "my-product-btn--active"}`}
                onClick={onToggle}
                title={p.is_active ? "Скрыть" : "Опубликовать"}
              >
                {p.is_active
                  ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                    </svg>
                }
              </button>
              {confirmingDelete
                ? <div className="my-product-confirm-delete">
                    <span>Удалить?</span>
                    <button className="my-product-btn my-product-btn--danger" onClick={onConfirmDelete}>Да</button>
                    <button className="my-product-btn" onClick={onCancelDelete}>Нет</button>
                  </div>
                : <button className="my-product-btn my-product-btn--danger" onClick={onDelete} title="Удалить">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" />
                      <path d="M10 11v6M14 11v6M9 6V4h6v2" />
                    </svg>
                  </button>
              }
            </div>
          </>
        )}
      </div>
      <details className="my-product-colors-details">
        <summary className="my-product-colors-summary">Цвета и палитра</summary>
        <SellerColorManager productId={p.id} />
      </details>
    </div>
  );
}
