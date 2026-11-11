import { Link } from "react-router-dom";
import { artForCategory } from "../lib/category-art";
import type { Product } from "../types";

/**
 * SuitsYourInterior — post-AR "Подходит к твоему интерьеру" tile.
 *
 * Master-Prompt 2 (Совет): "После размещения мебели автоматически предлагать
 * 'Подходит к вашему интерьеру' и показывать новые товары." Today similar
 * products only appeared if the buyer tapped "Другой" inside the AR-placed
 * bar — three taps deep. Most buyers never saw them.
 *
 * Now: surfaces 2–3 similar products immediately after Scene Viewer closes
 * (arWasPlaced && !inAr in ModelPage). Horizontal scroll strip with real
 * photos so it reads as an editorial Pinterest panel, not a "related items
 * carousel" upsell.
 *
 * Each card continues the quest — tap takes the buyer to a new product page
 * with ?ar=1 so they can place that piece in the same room mentally,
 * driving session time per the Master-Prompt KPI.
 */
interface Props {
  products: Product[];
  /** Category of the product the buyer just placed — used to pick the photo
      fallback when a similar item has no thumbnail yet. */
  categoryHint?: string;
}

export function SuitsYourInterior({ products, categoryHint }: Props) {
  if (products.length === 0) return null;

  // Cap at 6 — beyond that the horizontal scroll just hides everything anyway,
  // and the strip starts looking like a discount circular.
  const items = products.slice(0, 6);
  const fallbackArt = artForCategory(categoryHint);

  return (
    <section className="syi" aria-label="Подходит к твоему интерьеру">
      <header className="syi-head">
        <p className="syi-eyebrow">AI-подбор</p>
        <h2 className="syi-title">Подходит к&nbsp;твоему интерьеру</h2>
      </header>
      <div className="syi-strip">
        {items.map((p) => {
          const photo = p.thumbnail_url
            || (p.category ? artForCategory(p.category).card : fallbackArt.card);
          return (
            <Link
              key={p.id}
              to={`/model/${p.id}?ar=1`}
              className="syi-card"
            >
              <div className="syi-photo-wrap">
                <img
                  src={photo}
                  alt="" /* имя товара уже есть текстом в этой ссылке */
                  className="syi-photo"
                  loading="lazy"
                  decoding="async"
                  onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
                />
              </div>
              <div className="syi-meta">
                <span className="syi-name">{p.name}</span>
                {/* цена скрыта по фидбеку — мы витрина-примерочная, не магазин */}
              </div>
              <span className="syi-cta" aria-hidden>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
