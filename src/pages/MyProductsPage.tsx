import { useState, useEffect, useRef } from "react";
import { Camera } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { EmptyState } from "../components/EmptyState";
import { SellerColorManager } from "../components/SellerColorManager";
import { getMyProducts, updateMyProduct, deleteMyProduct, uploadProductThumbnail, isApiError } from "../lib/api";
import { toast } from "../hooks/useToast";
import { CATEGORY_SHORT_LABELS as CATEGORY_LABELS, ALL_CATEGORIES } from "../lib/categories";
import type { SellerProduct } from "../lib/api";

export function MyProductsPage() {
  useAuthGuard(["seller","admin"]);
  const navigate = useNavigate();
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState(0);
  const [editCategory, setEditCategory] = useState("furniture");
  const [editW, setEditW] = useState(0);
  const [editH, setEditH] = useState(0);
  const [editD, setEditD] = useState(0);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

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
    setEditPrice(p.price || 0);
    setEditCategory(p.category);
    setEditW(p.width_mm || 0);
    setEditH(p.height_mm || 0);
    setEditD(p.depth_mm || 0);
  };

  const saveEdit = async (id: number) => {
    setSaving(true);
    try {
      const patch = {
        name: editName.trim(),
        price: editPrice,
        category: editCategory,
        width_mm: editW || undefined,
        height_mm: editH || undefined,
        depth_mm: editD || undefined,
      };
      const orig = products.find(p => p.id === id);
      const dimsChanged = !!orig && (orig.width_mm !== editW || orig.height_mm !== editH || orig.depth_mm !== editD);
      await updateMyProduct(id, patch);
      setProducts(ps => ps.map(p => p.id === id ? { ...p, name: patch.name, price: editPrice, category: editCategory, width_mm: editW, height_mm: editH, depth_mm: editD } : p));
      setEditingId(null);
      // При смене габаритов сервер пересчитывает масштаб 3D-модели в фоне —
      // в AR объект встанет в реальный размер. Предупреждаем о задержке.
      toast.success(dimsChanged
        ? "Сохранено. Модель масштабируется под новые размеры — обновите через минуту"
        : "Сохранено");
    } catch {
      toast.error("Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  };

  // Замена фото в карточке: загружаем файл → сервер сразу обновляет
  // thumbnail_url и возвращает новый URL → обновляем локально.
  const replacePhoto = async (id: number, file: File) => {
    setSaving(true);
    try {
      const { thumbnail_url } = await uploadProductThumbnail(id, file);
      setProducts(ps => ps.map(p => p.id === id ? { ...p, thumbnail_url } : p));
      toast.success("Фото обновлено");
    } catch {
      toast.error("Не удалось загрузить фото");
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

  // Единый билдер пропсов карточки — чтобы не дублировать ~20 строк в active
  // и hidden секциях. Все edit-поля + сеттеры передаются сюда.
  const mkCardProps = (p: SellerProduct): CardProps => ({
    product: p,
    isEditing: editingId === p.id,
    saving,
    edit: { name: editName, price: editPrice, category: editCategory, w: editW, h: editH, d: editD },
    setEdit: { name: setEditName, price: setEditPrice, category: setEditCategory, w: setEditW, h: setEditH, d: setEditD },
    onStartEdit: () => startEdit(p),
    onSave: () => saveEdit(p.id),
    onCancel: () => setEditingId(null),
    onReplacePhoto: (f: File) => replacePhoto(p.id, f),
    onToggle: () => toggleActive(p),
    onDelete: () => setConfirmDelete(p.id),
    onView: () => navigate(`/model/${p.id}`),
    confirmingDelete: confirmDelete === p.id,
    onConfirmDelete: () => confirmAndDelete(p.id),
    onCancelDelete: () => setConfirmDelete(null),
  });

  return (
    <div className="page my-products-page sr sr-cab">
      <MetaTags title="Мои товары — ARdesign" description="Управление вашими AR-товарами" />
      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Мои товары</h1>
        <Link to="/add-product" className="icon-btn" aria-label="Добавить товар">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Link>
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
            <div className="my-products-list">
              {active.map(p => <ProductCard key={p.id} {...mkCardProps(p)} />)}
            </div>
          </section>
        )}

        {!loading && hidden.length > 0 && (
          <section className="my-products-section">
            <h2 className="my-products-section-title my-products-section-title--hidden">Скрытые ({hidden.length})</h2>
            <div className="my-products-list">
              {hidden.map(p => <ProductCard key={p.id} {...mkCardProps(p)} />)}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

interface CardProps {
  product: SellerProduct;
  isEditing: boolean; saving: boolean;
  edit: { name: string; price: number; category: string; w: number; h: number; d: number };
  setEdit: {
    name: (v: string) => void; price: (v: number) => void; category: (v: string) => void;
    w: (v: number) => void; h: (v: number) => void; d: (v: number) => void;
  };
  onStartEdit: () => void; onSave: () => void; onCancel: () => void;
  onReplacePhoto: (f: File) => void;
  onToggle: () => void; onDelete: () => void; onView: () => void;
  confirmingDelete: boolean; onConfirmDelete: () => void; onCancelDelete: () => void;
}

function ProductCard({ product: p, isEditing, saving,
  edit, setEdit, onStartEdit, onSave, onCancel, onReplacePhoto,
  onToggle, onDelete, onView,
  confirmingDelete, onConfirmDelete, onCancelDelete,
}: CardProps) {
  return (
    <div className={`my-product-card ${!p.is_active ? "my-product-card--hidden" : ""}`}>
      <div className="my-product-thumb-wrap" onClick={onView}>
        {/* Fallback на cover категории — раньше старые товары без фото
            показывали пустой чёрный квадрат («не подгрузилось»). Теперь
            падаем на /categories/<slug>.jpg, а если и его нет — на .svg
            через onError. Никогда не остаёмся с пустым местом. */}
        <img
          src={p.thumbnail_url || `/categories/${p.category}.jpg`}
          alt={p.name}
          className="my-product-thumb"
          onError={(e) => {
            const img = e.currentTarget;
            if (img.src.endsWith(".jpg")) img.src = img.src.replace(/\.jpg$/, ".svg");
            else if (img.src.endsWith(".svg")) img.src = "/categories/decor.svg";
          }}
        />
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
            <input className="input mp-edit-input" value={edit.name} onChange={e => setEdit.name(e.target.value)}
              placeholder="Название" autoFocus />
            <select className="input mp-edit-input" value={edit.category} onChange={e => setEdit.category(e.target.value)}>
              {ALL_CATEGORIES.map(c => <option key={c.slug} value={c.slug}>{c.ru}</option>)}
            </select>
            <input className="input mp-edit-input" type="number" min={0} value={edit.price || ""}
              onChange={e => setEdit.price(parseInt(e.target.value) || 0)} placeholder="Цена, BYN (0 = договорная)" />
            <div className="mp-edit-dims">
              <input className="input" type="number" min={0} value={edit.w || ""} onChange={e => setEdit.w(parseInt(e.target.value) || 0)} placeholder="Ширина, мм" />
              <input className="input" type="number" min={0} value={edit.h || ""} onChange={e => setEdit.h(parseInt(e.target.value) || 0)} placeholder="Высота, мм" />
              <input className="input" type="number" min={0} value={edit.d || ""} onChange={e => setEdit.d(parseInt(e.target.value) || 0)} placeholder="Глубина, мм" />
            </div>
            <label className="mp-edit-photo">
              <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }}
                onChange={e => { const f = e.target.files?.[0]; if (f) onReplacePhoto(f); e.target.value = ""; }} />
              <Camera size={14} strokeWidth={1.8} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 6 }} />Заменить фото
            </label>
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
              <Link className="my-product-views" to={`/qr/${p.id}`}>QR-табличка</Link>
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
