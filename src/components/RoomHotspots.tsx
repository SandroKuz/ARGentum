/**
 * RoomHotspots — «выберите прямо в комнате» (приём shop-the-look, референс
 * основателя: hekajans.com/shopify-templates-mobilya).
 *
 * Фото настоящей гостиной, на предметах — пульсирующие точки. Наведение,
 * фокус или тап по точке (или по самому предмету) приглушает сцену, вокруг
 * предмета прорисовываются коралловые AR-уголки — так камера «находит» вещь,
 * — и выезжает стеклянная карточка с переходом в раздел каталога.
 *
 * Пока человек не трогал сцену, «камера» сама обходит предметы (только в
 * зоне видимости, reduced-motion — без тура). Без цен и миллиметров на фото:
 * товар на снимке не наш, выдумывать нельзя (МАРТ).
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { artForCategory } from "../lib/category-art";

type Spot = {
  slug: string;
  /** Точка, % от кадра. */
  x: number; y: number;
  /** Рамка предмета, % от кадра: [x1, y1, x2, y2]. */
  box: [number, number, number, number];
  name: string;
  line: string;
};

// Координаты сняты с кадра Pexels 3705529 (2600×1722).
const SPOTS: Spot[] = [
  { slug: "stairs", x: 29.5, y: 28.7, box: [2, 2, 41, 98], name: "Лестница", line: "Увидите, как марш встанет в проём и сколько места останется для прохода." },
  { slug: "decor", x: 59.5, y: 42.6, box: [56.6, 34.3, 62.5, 51.3], name: "Картина", line: "Какой формат нужен над вашим диваном — видно сразу, без примерки на глаз." },
  { slug: "lighting", x: 71.8, y: 39.2, box: [69.3, 17, 74.5, 48.3], name: "Светильник", line: "Подвес на своей высоте над своим столом — до сверления потолка." },
  { slug: "furniture", x: 62.5, y: 72.5, box: [43.5, 61.5, 80, 86.8], name: "Диван", line: "Проверьте, останется ли проход до стола и окна, ещё до доставки." },
  { slug: "windows", x: 93, y: 51.3, box: [84.5, 31.7, 100, 81.5], name: "Окно", line: "Раскладка и цвет рамы — на своей стене, а не на картинке." },
];

const TOUR = [3, 0, 2, 4, 1]; // диван → лестница → свет → окно → картина
const TOUR_MS = 3200;

export function RoomHotspots() {
  const [active, setActive] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Тур «камеры»: обходит предметы, пока секция видна и никто не вмешался.
  useEffect(() => {
    const el = stageRef.current;
    if (!el || touched) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let timer = 0, step = 0, inView = false;
    const tick = () => {
      if (!inView) return;
      setActive(TOUR[step % TOUR.length]);
      step++;
      if (!reduce) timer = window.setTimeout(tick, TOUR_MS);
    };
    const io = new IntersectionObserver(([en]) => {
      inView = en.isIntersecting;
      window.clearTimeout(timer);
      if (inView) timer = window.setTimeout(tick, step ? TOUR_MS : 700);
    }, { threshold: 0.45 });
    io.observe(el);
    return () => { io.disconnect(); window.clearTimeout(timer); };
  }, [touched]);

  // Esc и тап мимо — закрыть.
  useEffect(() => {
    if (active === null) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setTouched(true); setActive(null); } };
    const onDown = (e: PointerEvent) => {
      if (!stageRef.current?.contains(e.target as Node)) return;
      const t = e.target as HTMLElement;
      if (!t.closest(".sr-room-dot, .sr-room-hit, .sr-room-card")) { setTouched(true); setActive(null); }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [active]);

  const open = (i: number) => { setTouched(true); setActive(i); };
  const s = active === null ? null : SPOTS[active];

  const boxStyle = (b: Spot["box"]): CSSProperties => ({
    left: `${b[0]}%`, top: `${b[1]}%`, width: `${b[2] - b[0]}%`, height: `${b[3] - b[1]}%`,
  });

  return (
    <section className="sr-room" aria-labelledby="sr-room-title">
      <div className="sr-room-head">
        <h2 id="sr-room-title" className="sr-h2 sr-reveal">
          Выбирайте прямо в&nbsp;комнате. <span className="sr-quiet">Нажмите на&nbsp;любой предмет.</span>
        </h2>
      </div>

      <div
        ref={stageRef}
        className={`sr-room-stage${s ? " is-active" : ""}`}
        onPointerLeave={(e) => { if (e.pointerType === "mouse" && touched) setActive(null); }}
      >
        <div className="sr-room-frame">
        <picture>
          <source type="image/avif" srcSet="/img/life/room-1200.avif 1200w, /img/life/room-2000.avif 2000w" sizes="(min-width: 1280px) 1240px, 100vw" />
          <img
            className="sr-room-img"
            src="/img/life/room-1200.jpg"
            srcSet="/img/life/room-1200.jpg 1200w, /img/life/room-2000.jpg 2000w"
            sizes="(min-width: 1280px) 1240px, 100vw"
            width={1200} height={795}
            alt="Светлая гостиная: деревянная лестница, диван, подвесной светильник, картина и большое окно"
            loading="lazy" decoding="async"
          />
        </picture>

        {/* Невидимые зоны предметов: наведение на сам предмет тоже работает. */}
        {SPOTS.map((sp, i) => (
          <div key={`h${sp.slug}`} className="sr-room-hit" style={boxStyle(sp.box)} aria-hidden="true"
            onPointerEnter={(e) => { if (e.pointerType === "mouse") open(i); }}
            onClick={() => open(i)} />
        ))}

        {/* Луч света + AR-уголки едут к выбранному предмету. */}
        <div className="sr-room-spot" style={s ? boxStyle(s.box) : boxStyle([40, 40, 60, 60])} aria-hidden="true">
          <span className="sr-room-corners" key={active ?? -1} />
        </div>

        {SPOTS.map((sp, i) => (
          <button
            key={sp.slug}
            type="button"
            className={`sr-room-dot${active === i ? " is-on" : ""}`}
            style={{ left: `${sp.x}%`, top: `${sp.y}%` }}
            aria-label={`${sp.name}: показать`}
            aria-expanded={active === i}
            aria-controls="sr-room-card"
            onPointerEnter={(e) => { if (e.pointerType === "mouse") open(i); }}
            onFocus={() => open(i)}
            onClick={() => open(i)}
          >
            <span aria-hidden="true" />
          </button>
        ))}
        </div>

        {s && (
          <div
            id="sr-room-card"
            key={s.slug}
            className={`sr-room-card${s.x > 50 ? " to-left" : ""}${s.y > 62 ? " to-up" : s.y < 36 ? " to-down" : ""}`}
            // Карточка встаёт сбоку от РАМКИ предмета, а не от точки — не закрывает вещь.
            style={{ "--ax": `${s.x > 50 ? s.box[0] : s.box[2]}%`, "--y": `${s.y}%` } as CSSProperties}
            role="group"
            aria-label={s.name}
          >
            <img className="sr-room-thumb" src={artForCategory(s.slug).thumb} alt="" width={64} height={64} loading="lazy" decoding="async" />
            <div className="sr-room-body">
              <b>{s.name}</b>
              <span className="sr-room-sub">{artForCategory(s.slug).sub}</span>
              <p>{s.line}</p>
              <Link to={`/${s.slug}`} className="sr-room-cta">
                Примерить у&nbsp;себя
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
