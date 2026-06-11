import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

/**
 * SocialProofWall — реальные истории, не шаблонные отзывы.
 *
 * Master-Prompt 2 (Совет): "Социальное доказательство. Встроить реальные
 * лица пользователей. Показывать: счастливых покупателей, фото домов,
 * отзывы, результаты AR-примерки. НЕ использовать шаблонные отзывы."
 *
 * Replaces the old REVIEWS section (hardcoded "Марина К. / Алексей В. /
 * Светлана П." — литералные шаблоны). Renders a Pinterest-style 3-card
 * masonry per real story:
 *   • face   — портрет покупателя
 *   • home   — фото его реального интерьера
 *   • result — AR-скриншот примерки
 * Plus a quote pulled from his message.
 *
 * DROP-IN. Each entry probes /public/social-proof/{slug}-face.jpg —
 * if missing, the entry is silently dropped. So this section grows as the
 * founder collects real stories. If ZERO entries are live, a "be first"
 * CTA card replaces the wall instead of showing fake content.
 *
 * TO ADD A STORY:
 *   1. public/social-proof/{slug}-face.jpg   (квадрат, ~600×600)
 *   2. public/social-proof/{slug}-home.jpg   (портрет 4:5, фото комнаты)
 *   3. public/social-proof/{slug}-result.jpg (AR-скриншот, ~1080w)
 *   4. Add an entry to STORIES below
 */
interface Story {
  slug:        string;
  name:        string;
  city:        string;
  quote:       string;
  triedSlug:   string;   // category slug → ссылка обратно в каталог
  triedLabel:  string;   // "Дверь Металюкс М100"
}

// Founder fills as real stories land. Empty = "be first" CTA renders instead.
const STORIES: Story[] = [
  // { slug: "marina-minsk", name: "Марина", city: "Минск",
  //   quote: "Сомневалась с цветом — примерила прямо в коридоре. Сразу стало понятно, заказала.",
  //   triedSlug: "entrance", triedLabel: "Входная дверь" },
];

export function SocialProofWall() {
  // Probe each story's face — entries without a real photo are hidden.
  const [live, setLive] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let alive = true;
    STORIES.forEach(s => {
      const img = new Image();
      img.onload  = () => { if (alive) setLive(p => ({ ...p, [s.slug]: true })); };
      img.onerror = () => { if (alive) setLive(p => ({ ...p, [s.slug]: false })); };
      img.src = `/social-proof/${s.slug}-face.jpg`;
    });
    return () => { alive = false; };
  }, []);

  const visible = STORIES.filter(s => live[s.slug]);

  if (visible.length === 0) {
    // Master-prompt: NO template reviews. So when there's nothing real, we
    // show an invitation to be first — honest, on-brand, drives UGC.
    return (
      <section className="spw spw--empty" aria-label="Социальное доказательство">
        <header className="spw-head">
          <p className="spw-eyebrow">Реальные истории</p>
          <h2 className="spw-title">Будь первым</h2>
          <p className="spw-sub">
            Примерь дома, поделись скриншотом —<br />
            появишься тут под своим именем.
          </p>
        </header>
        <div className="spw-empty-card">
          <div className="spw-empty-mark" aria-hidden>
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
          </div>
          <p className="spw-empty-line">
            Примерил дверь, диван или светильник? Сделай скриншот в AR
            и пришли — поставим в эту стену.
          </p>
          <Link to="/doors/entrance" className="spw-empty-cta">
            Открыть каталог
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="spw" aria-label="Социальное доказательство">
      <header className="spw-head">
        <p className="spw-eyebrow">Реальные истории</p>
        <h2 className="spw-title">Так это выглядит у других</h2>
      </header>
      <div className="spw-grid">
        {visible.map(s => (
          <article key={s.slug} className="spw-card">
            {/* Top row: customer face + identity */}
            <div className="spw-id">
              <img
                className="spw-face"
                src={`/social-proof/${s.slug}-face.jpg`}
                alt={s.name}
                loading="lazy"
                onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
              />
              <div className="spw-id-text">
                <span className="spw-name">{s.name}</span>
                <span className="spw-city">{s.city}</span>
              </div>
            </div>

            {/* Diptych: home photo + AR result */}
            <div className="spw-diptych">
              <img
                className="spw-home"
                src={`/social-proof/${s.slug}-home.jpg`}
                alt={`Комната ${s.name}`}
                loading="lazy"
                onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
              />
              <img
                className="spw-result"
                src={`/social-proof/${s.slug}-result.jpg`}
                alt={`AR-результат ${s.name}`}
                loading="lazy"
                onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
              />
              <span className="spw-result-tag" aria-hidden>в AR</span>
            </div>

            <blockquote className="spw-quote">«{s.quote}»</blockquote>

            <Link to={`/doors/${s.triedSlug}`} className="spw-cta">
              {s.triedLabel}
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
