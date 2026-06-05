import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

/**
 * CategoryCarousel — TOONHUB-style 3D category carousel.
 *
 * One centre item + two close siblings + one back item, all animating
 * simultaneously over 650ms. Background fades through brand moods.
 * Adapted from the founder's reference: 4-role logic stretched over 6
 * categories with a swipe + arrows, plus a touch-friendly Apple-grade
 * easing curve.
 *
 * Photos are Unsplash CDN (free hotlinking, licensed) so we ship real
 * imagery on day one without a content pipeline. Each category also
 * exports its own dark mood-color so the backdrop shifts as the buyer
 * navigates — premium feel without distracting from the product.
 */
export interface CarouselItem {
  slug:  string;
  label: string;
  sub:   string;
  image: string;
  bg:    string; // backdrop colour while this item is centred
}

const ITEMS: CarouselItem[] = [
  {
    slug: "entrance",
    label: "Двери",
    sub: "Входные · межкомнатные",
    image: "https://images.unsplash.com/photo-1558618047-3c8c76ca7d13?w=800&q=80&auto=format&fit=crop",
    bg: "#1a0e0a",
  },
  {
    slug: "furniture",
    label: "Мягкая мебель",
    sub: "Диваны · кресла · пуфы",
    image: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&q=80&auto=format&fit=crop",
    bg: "#13182a",
  },
  {
    slug: "bedroom",
    label: "Корпусная мебель",
    sub: "Шкафы · комоды · стеллажи",
    image: "https://images.unsplash.com/photo-1538688525198-9b88f6f53126?w=800&q=80&auto=format&fit=crop",
    bg: "#1a1410",
  },
  {
    slug: "office",
    label: "Столы и стулья",
    sub: "Обеденные · рабочие · барные",
    image: "https://images.unsplash.com/photo-1577140917170-285929fb55b7?w=800&q=80&auto=format&fit=crop",
    bg: "#0d1814",
  },
  {
    slug: "outdoor",
    label: "Уличная мебель",
    sub: "Сад · терраса · беседка",
    image: "https://images.unsplash.com/photo-1605116959581-1c2d35ce4a76?w=800&q=80&auto=format&fit=crop",
    bg: "#11180c",
  },
  {
    slug: "decor",
    label: "Остальное",
    sub: "Свет · декор · сантехника",
    image: "https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=800&q=80&auto=format&fit=crop",
    bg: "#15101a",
  },
];

type Role = "center" | "left" | "right" | "back" | "hidden";

export function CategoryCarousel() {
  const [active, setActive] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const touchX = useRef<number | null>(null);

  // Preload all images so navigation has no flash.
  useEffect(() => {
    ITEMS.forEach((c) => { const img = new Image(); img.src = c.image; });
  }, []);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const navigate = (dir: "next" | "prev") => {
    if (animating) return;
    setAnimating(true);
    setActive((p) => dir === "next" ? (p + 1) % ITEMS.length : (p + ITEMS.length - 1) % ITEMS.length);
    window.setTimeout(() => setAnimating(false), 650);
  };

  const onTouchStart = (e: React.TouchEvent) => { touchX.current = e.touches[0].clientX; };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    if (Math.abs(dx) > 50) navigate(dx < 0 ? "next" : "prev");
    touchX.current = null;
  };

  // Role assignment: distance modulo N decides where the item sits.
  const N = ITEMS.length;
  const roleOf = (i: number): Role => {
    const offset = ((i - active) % N + N) % N;
    if (offset === 0)         return "center";
    if (offset === 1)         return "right";
    if (offset === N - 1)     return "left";
    if (offset === 2 || offset === N - 2) return "back";
    return "hidden";
  };

  const cur = ITEMS[active];

  return (
    <section
      className="cc-hero"
      style={{ backgroundColor: cur.bg }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      aria-roledescription="carousel"
    >
      {/* Grain overlay — adds organic warmth on flat colour backdrops. */}
      <div className="cc-grain" aria-hidden />

      {/* Ghost display text behind the figures. */}
      <div className="cc-ghost" aria-hidden>ПРИМЕРЬ</div>

      {/* Brand mark, top-left. */}
      <p className="cc-brand">КАТАЛОГ</p>

      {/* The carousel stage. */}
      <div className="cc-stage" aria-live="polite">
        {ITEMS.map((c, i) => {
          const role = roleOf(i);
          return (
            <Link
              key={c.slug}
              to={`/doors/${c.slug}`}
              className={`cc-item cc-item--${role}${isMobile ? " cc-item--mobile" : ""}`}
              aria-label={c.label}
              aria-hidden={role === "hidden"}
              tabIndex={role === "center" ? 0 : -1}
            >
              <img
                src={c.image}
                alt={c.label}
                draggable={false}
                loading={role === "center" || role === "left" || role === "right" ? "eager" : "lazy"}
              />
            </Link>
          );
        })}
      </div>

      {/* Bottom-left: title + sub + nav arrows. */}
      <div className="cc-bottom-left">
        <p className="cc-title">{cur.label}</p>
        <p className="cc-sub">{cur.sub}</p>
        <div className="cc-nav">
          <button className="cc-nav-btn" onClick={() => navigate("prev")} aria-label="Предыдущая категория">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          <button className="cc-nav-btn" onClick={() => navigate("next")} aria-label="Следующая категория">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom-right: discover/CTA link. */}
      <Link to={`/doors/${cur.slug}`} className="cc-discover">
        <span>ПРИМЕРИТЬ</span>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M12 5l7 7-7 7" />
        </svg>
      </Link>
    </section>
  );
}
