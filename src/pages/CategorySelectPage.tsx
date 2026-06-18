/**
 * /catalog — экран выбора категории (по эскизу владельца).
 *
 * Вертикальный список: иконка-фото + название категории → ведёт на
 * /doors/:slug (существующий CatalogPage с фильтром брендов и моделями).
 * Заменяет прямой переход «Каталог» → /doors/entrance: сначала покупатель
 * выбирает ЧТО примеряет, потом попадает в ленту моделей.
 */
import { Link } from "react-router-dom";
import { MetaTags } from "../components/MetaTags";
import { ALL_CATEGORIES } from "../lib/categories";
import { artForCategory } from "../lib/category-art";

const GROUPS: { key: string; label: string }[] = [
  { key: "doors",    label: "Двери" },
  { key: "interior", label: "Интерьер" },
  { key: "exterior", label: "Экстерьер и сад" },
];

export function CategorySelectPage() {
  return (
    <div className="page catsel-page">
      <MetaTags
        title="Что примеряем? — ARdesign"
        description="Выберите категорию — двери, мебель, свет, декор — и примерьте у себя дома в AR до покупки."
        url="https://ardesign.by/catalog"
      />

      <header className="page-header catsel-header">
        <Link to="/" className="back-btn" aria-label="На главную">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Что примеряем?</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="page-body catsel-body">
        {GROUPS.map(group => {
          const items = ALL_CATEGORIES.filter(c => c.group === group.key);
          if (items.length === 0) return null;
          return (
            <section key={group.key} className="catsel-group">
              <h2 className="catsel-group-title">{group.label}</h2>
              <div className="catsel-list">
                {items.map(c => (
                  <Link key={c.slug} to={`/doors/${c.slug}`} className="catsel-row">
                    <span className="catsel-thumb">
                      <img
                        src={artForCategory(c.slug).thumb}
                        alt=""
                        loading="lazy"
                        onError={(e) => {
                          const el = e.currentTarget;
                          if (el.src.endsWith(".jpg")) el.src = el.src.replace(/\.jpg$/, ".svg");
                        }}
                      />
                    </span>
                    <span className="catsel-text">
                      <span className="catsel-name">{c.ru}</span>
                    </span>
                    <svg className="catsel-chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </main>
    </div>
  );
}
