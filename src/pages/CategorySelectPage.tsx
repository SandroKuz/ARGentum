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
    <div className="page catsel-page sr sr-catsel">
      <MetaTags
        title="Что примеряем? — ARdesign"
        description="Выберите категорию — двери, мебель, свет, декор — и примерьте у себя дома в AR до покупки."
        url="https://ardesign.by/catalog"
      />

      <header className="sr-bar">
        <Link to="/" className="sr-bar-btn" aria-label="На главную">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
        <span className="sr-bar-title" aria-hidden>Каталог</span>
        <span className="sr-bar-btn sr-bar-btn--ghost" aria-hidden />
      </header>

      <main className="sr-cat-in sr-catsel-body">
        <div className="sr-cat-intro">
          <h1 className="sr-h1">Что примеряем?</h1>
          <p className="sr-cat-sub">Выберите категорию — и&nbsp;поставьте предмет у себя дома в&nbsp;реальном размере.</p>
        </div>

        {/* Телефон — вертикальный список (эскиз владельца), десктоп — плитки. */}
        {GROUPS.map(group => {
          const items = ALL_CATEGORIES.filter(c => c.group === group.key);
          if (items.length === 0) return null;
          return (
            <section key={group.key} className="sr-catsel-group" aria-labelledby={`g-${group.key}`}>
              <h2 id={`g-${group.key}`} className="sr-catsel-group-title">{group.label}</h2>
              <div className="sr-catsel-list">
                {items.map(c => (
                  <Link key={c.slug} to={`/${c.slug}`} className="sr-catsel-item">
                    <span className="sr-catsel-thumb">
                      <img
                        src={artForCategory(c.slug).thumb}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          const el = e.currentTarget;
                          if (el.src.endsWith(".jpg")) el.src = el.src.replace(/\.jpg$/, ".svg");
                        }}
                      />
                    </span>
                    <span className="sr-catsel-name">{c.ru}</span>
                    <svg className="sr-catsel-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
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
