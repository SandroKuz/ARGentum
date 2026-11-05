/**
 * ArReturnSheet — шит «Узнать цену», который встречает покупателя в момент
 * возврата из нативной AR (Scene Viewer / Quick Look).
 *
 * Почему здесь, а не кнопкой внутри AR: в Scene Viewer кнопку рисует Google
 * («Перейти на сайт», текст не меняется) — основатель её убрал. Возврат на
 * страницу работает одинаково на Android и iPhone и это пик намерения: человек
 * только что увидел вещь у себя в комнате.
 *
 * Тексты честные (МАРТ): никаких таймеров, «осталось 2 шт.» и выдуманных цифр.
 * Триггер — эффект владения: «вы уже увидели его у себя».
 */
import { useEffect, useRef } from "react";
import type { Product } from "../types";
import { WishlistBtn } from "./WishlistBtn";

interface Props {
  product: Product;
  onInquiry: () => void;
  onRetry: () => void;
  onClose: () => void;
}

export function ArReturnSheet({ product, onInquiry, onRetry, onClose }: Props) {
  const primaryRef = useRef<HTMLButtonElement>(null);

  // Фокус на главное действие + закрытие по Esc (доступность).
  useEffect(() => {
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const hasDims = product.width_mm > 0 && product.height_mm > 0;

  return (
    <div className="ars-backdrop" onClick={onClose} role="presentation">
      <section
        className="ars-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ars-title"
        onClick={e => e.stopPropagation()}
      >
        <span className="ars-grabber" aria-hidden />
        <button type="button" className="ars-close" onClick={onClose} aria-label="Закрыть">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>

        <div className="ars-head">
          {product.thumbnail_url && <img src={product.thumbnail_url} alt="" className="ars-thumb" />}
          <div className="ars-head-text">
            <p className="ars-eyebrow">Вы только что примерили</p>
            <p className="ars-name">{product.name}</p>
            {hasDims && (
              <p className="ars-dims">
                {product.width_mm} × {product.height_mm}{product.depth_mm > 0 ? ` × ${product.depth_mm}` : ""} мм · в реальном размере
              </p>
            )}
          </div>
        </div>

        <h2 id="ars-title" className="ars-title">Встал как надо?</h2>
        <p className="ars-sub">Вы уже увидели его у себя дома. Остался один шаг — узнать цену и&nbsp;наличие у&nbsp;продавца.</p>

        <button ref={primaryRef} type="button" className="ars-primary" onClick={onInquiry}>
          Узнать цену и наличие
        </button>

        <div className="ars-secondary">
          <button type="button" className="ars-ghost" onClick={onRetry}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="12" r="3" /></svg>
            Примерить ещё раз
          </button>
          <span className="ars-save">
            <WishlistBtn productId={product.id} className="ars-heart" />
            <span>В избранное</span>
          </span>
        </div>
      </section>
    </div>
  );
}
