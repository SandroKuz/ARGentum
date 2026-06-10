import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { toast } from "../hooks/useToast";
import { CATEGORY_LABELS } from "../lib/categories";

/**
 * AdminProductEditor — модалка «Создать/Редактировать товар» для админа.
 *
 * Делает PATCH /api/admin/products/:id если передан editing товар,
 * иначе POST /api/admin/products для создания. Не для продавца — у него
 * свой /add-product (с Meshy-генерацией из фото); админу даём прямой
 * ввод полей (имя, описание, цена, GLB-URL, thumbnail-URL, размеры).
 *
 * Hard-delete отдельной кнопкой (только если editing) — DELETE /api/admin/products/:id.
 * Соответствующий confirm — обязателен, потому что прерывает реф-ссылки и историю.
 */
export interface AdminEditableProduct {
  id?: number;
  name: string;
  description: string;
  price: number;
  category: string;
  model_url: string;
  thumbnail_url?: string | null;
  width_mm?: number;
  height_mm?: number;
  depth_mm?: number;
}

interface Props {
  editing: AdminEditableProduct | null;     // null → создание, заполненный → редактирование
  open: boolean;
  onClose: () => void;
  onSaved: () => void;                       // parent re-fetch
}

const EMPTY: AdminEditableProduct = {
  name: "", description: "", price: 0,
  category: "entrance", model_url: "", thumbnail_url: "",
  width_mm: 900, height_mm: 2050, depth_mm: 40,
};

export function AdminProductEditor({ editing, open, onClose, onSaved }: Props) {
  const [form, setForm] = useState<AdminEditableProduct>(EMPTY);
  const [busy, setBusy] = useState(false);
  const isEdit = !!editing?.id;

  useEffect(() => {
    if (open) setForm(editing ? { ...EMPTY, ...editing } : EMPTY);
  }, [open, editing]);

  if (!open) return null;

  const set = <K extends keyof AdminEditableProduct>(k: K, v: AdminEditableProduct[K]) =>
    setForm(f => ({ ...f, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.category || !form.price || !form.model_url) {
      toast.error("Заполни обязательные: название, категория, цена, GLB-URL");
      return;
    }
    setBusy(true);
    try {
      if (isEdit && editing?.id) {
        await apiFetch(`/api/admin/products/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(form),
        });
        toast.success("Товар обновлён", "✓");
      } else {
        await apiFetch(`/api/admin/products`, {
          method: "POST",
          body: JSON.stringify(form),
        });
        toast.success("Товар создан", "✓");
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error("Ошибка сохранения: " + (err as Error).message);
    } finally { setBusy(false); }
  };

  const hardDelete = async () => {
    if (!editing?.id) return;
    if (!confirm(`Полностью удалить «${editing.name}»? Это безвозвратно — историю просмотров и реферальные ссылки тоже снесёт. Для скрытия из каталога используй переключатель «Скрыть».`)) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/products/${editing.id}`, { method: "DELETE" });
      toast.success("Товар удалён", "✓");
      onSaved();
      onClose();
    } catch (err) {
      toast.error("Ошибка удаления: " + (err as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div className="ape-overlay" onClick={onClose}>
      <div className="ape-modal" onClick={e => e.stopPropagation()}>
        <button className="ape-close" onClick={onClose} aria-label="Закрыть" disabled={busy}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>

        <header className="ape-head">
          <h3 className="ape-title">{isEdit ? "Редактировать товар" : "Создать товар"}</h3>
          <p className="ape-sub">Все поля кроме GLB-URL — изменяемы. Файл .glb должен уже лежать в R2 или /models/.</p>
        </header>

        <form className="ape-form" onSubmit={save}>
          <label className="ape-label">
            <span>Название *</span>
            <input className="ape-input" value={form.name} onChange={e => set("name", e.target.value)} required maxLength={200} placeholder="Металюкс М100" />
          </label>

          <label className="ape-label">
            <span>Категория *</span>
            <select className="ape-input" value={form.category} onChange={e => set("category", e.target.value)} required>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>

          <label className="ape-label">
            <span>Цена (BYN) *</span>
            <input className="ape-input" type="number" min="0" max="999999" value={form.price} onChange={e => set("price", Number(e.target.value))} required />
          </label>

          <label className="ape-label ape-full">
            <span>GLB-URL (3D-модель) *</span>
            <input className="ape-input" value={form.model_url} onChange={e => set("model_url", e.target.value)} required placeholder="/models/door.glb или https://pub-….r2.dev/abc.glb" />
          </label>

          <label className="ape-label ape-full">
            <span>Thumbnail URL (фото для каталога)</span>
            <input className="ape-input" value={form.thumbnail_url ?? ""} onChange={e => set("thumbnail_url", e.target.value)} placeholder="https://… или пусто (используется обложка категории)" />
          </label>

          <label className="ape-label ape-full">
            <span>Описание</span>
            <textarea className="ape-input ape-textarea" rows={3} value={form.description} onChange={e => set("description", e.target.value)} maxLength={2000} placeholder="Материал, особенности, гарантия…" />
          </label>

          <div className="ape-row3">
            <label className="ape-label">
              <span>Ширина, мм</span>
              <input className="ape-input" type="number" value={form.width_mm ?? 900} onChange={e => set("width_mm", Number(e.target.value))} />
            </label>
            <label className="ape-label">
              <span>Высота, мм</span>
              <input className="ape-input" type="number" value={form.height_mm ?? 2050} onChange={e => set("height_mm", Number(e.target.value))} />
            </label>
            <label className="ape-label">
              <span>Глубина, мм</span>
              <input className="ape-input" type="number" value={form.depth_mm ?? 40} onChange={e => set("depth_mm", Number(e.target.value))} />
            </label>
          </div>

          <div className="ape-actions">
            {isEdit && (
              <button type="button" className="ape-btn ape-btn--danger" onClick={hardDelete} disabled={busy}>
                Удалить навсегда
              </button>
            )}
            <button type="button" className="ape-btn ape-btn--ghost" onClick={onClose} disabled={busy}>
              Отмена
            </button>
            <button type="submit" className="ape-btn ape-btn--primary" disabled={busy}>
              {busy ? "…" : isEdit ? "Сохранить" : "Создать"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
