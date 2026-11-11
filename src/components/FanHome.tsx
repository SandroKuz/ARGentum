/**
 * FanHome — главная «Веер образцов».
 *
 * Мир: веер образцов из дверного салона, раскрытый над настоящей квартирой.
 * Каждый элемент управления — полоса материала (шпон, лак, обивка).
 *
 * Сцена: реальное фото комнаты на всю ширину. Один раз за сессию свет
 * «сканирует» пол снизу вверх, как AR ищет плоскость: за линией фото
 * становится цветным, на предметах загораются точки. Наведение, фокус или
 * тап по точке раскрывает из неё полосу-образец: кусок материала, снятый с
 * этого же предмета на фото, название и «Примерить у себя». Комнаты листаются
 * веером внизу справа; будущие комнаты — пустые слоты «скоро».
 *
 * Без новых зависимостей: позиционирование точек учитывает object-fit: cover,
 * переход между комнатами — View Transitions API с фолбэком, reduced-motion
 * гасит скан, пульс и вращения.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { flushSync } from "react-dom";

type Spot = {
  id: string;
  /** Точка на предмете, % кадра. */
  x: number; y: number;
  /** Центр образца материала на предмете, % кадра (откуда «снят» кусок). */
  sx: number; sy: number;
  name: string;
  line: string;
  to: string;
};
type Room = {
  id: string;
  name: string;
  img: string;        // базовое имя без расширения, в /img/home/
  w: number; h: number;
  alt: string;
  /** Точка фокуса кадра для object-position на узких экранах, %. */
  fx: number;
  spots: Spot[];
};

// Фото: Max Vakhtbovych, Pexels (одна квартира: 6758788, 6758779, 6758785, 6758770),
// лицензия Pexels; мелкие значки бытовой техники размыты (лицензия запрещает
// подразумевать поддержку брендов).
export const ROOMS: Room[] = [
  {
    id: "living", name: "Гостиная", img: "living", w: 2400, h: 1604, fx: 40,
    alt: "Гостиная: светлый угловой диван, коричневое кресло, обеденный стол и кухня в дубе и мраморе",
    spots: [
      { id: "sofa", x: 13, y: 60, sx: 9, sy: 63, name: "Диваны", line: "Диван в натуральную величину: проход и пропорции видно сразу.", to: "/furniture" },
      { id: "armchair", x: 27, y: 77, sx: 25, sy: 73, name: "Кресла", line: "Как кресло смотрится рядом с вашим диваном.", to: "/furniture" },
      { id: "table", x: 52, y: 56, sx: 52, sy: 54, name: "Столы", line: "Сколько места останется вокруг стола со стульями.", to: "/furniture" },
      { id: "kitchen", x: 78, y: 42, sx: 76, sy: 42, name: "Кухни", line: "Фасады и высота шкафов в вашей кухне, ещё до замера.", to: "/kitchen" },
    ],
  },
  {
    id: "kitchen", name: "Кухня-столовая", img: "kitchen", w: 2400, h: 1602, fx: 50,
    alt: "Кухня-столовая: графитовые и дубовые фасады, мраморный стол со стульями, белая межкомнатная дверь",
    spots: [
      { id: "kitchen2", x: 70, y: 44, sx: 70, sy: 40, name: "Кухни", line: "Фасады и высота шкафов в вашей кухне, ещё до замера.", to: "/kitchen" },
      { id: "table2", x: 50, y: 57, sx: 48, sy: 62, name: "Столы и стулья", line: "Сколько места останется вокруг стола со стульями.", to: "/furniture" },
      { id: "door", x: 96, y: 50, sx: 97, sy: 42, name: "Межкомнатные двери", line: "Цвет и фактура двери на фоне ваших стен и пола.", to: "/interior" },
      { id: "sofa2", x: 8, y: 70, sx: 6, sy: 68, name: "Диваны", line: "Диван в натуральную величину: проход и пропорции видно сразу.", to: "/furniture" },
    ],
  },
  {
    id: "hall", name: "Прихожая", img: "hall", w: 1600, h: 2397, fx: 45,
    alt: "Прихожая: встроенный шкаф из дуба во всю стену и белая входная дверь",
    spots: [
      { id: "wardrobe", x: 21, y: 62, sx: 20, sy: 60, name: "Шкафы", line: "Шкаф во всю стену: высота, глубина и фасады у вас дома.", to: "/bedroom" },
      { id: "entrance", x: 63, y: 51, sx: 63, sy: 46, name: "Входные двери", line: "Дверь в вашем проёме в натуральную величину. Точный размер по замеру продавца.", to: "/entrance" },
    ],
  },
  {
    id: "bedroom", name: "Спальня", img: "bedroom", w: 2400, h: 1602, fx: 50,
    alt: "Спальня: кровать с бархатным изголовьем, гардеробная за стеклом и открытая межкомнатная дверь",
    spots: [
      { id: "bed", x: 36, y: 60, sx: 26, sy: 52, name: "Кровати", line: "Кровать нужного размера: сколько места останется у стен.", to: "/bedroom" },
      { id: "wardrobe2", x: 60, y: 42, sx: 60, sy: 44, name: "Гардеробные и шкафы", line: "Гардеробная или шкаф в вашей спальне до заказа.", to: "/bedroom" },
      { id: "door2", x: 89, y: 47, sx: 90, sy: 40, name: "Межкомнатные двери", line: "Цвет и фактура двери на фоне ваших стен и пола.", to: "/interior" },
    ],
  },
];
/** Будущие комнаты: открываются, когда подключатся продавцы этих категорий. */
const SOON = ["Лестница", "Двор"];

const SCAN_KEY = "ardesign:scan-seen";
const ROOM_KEY = "ardesign:room";

function reducedMotion() {
  return typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
}
function readSession(key: string) { try { return sessionStorage.getItem(key); } catch { return null; } }
function writeSession(key: string, v: string) { try { sessionStorage.setItem(key, v); } catch { /* приватный режим */ } }

/** Пересчёт % кадра в px контейнера с учётом object-fit: cover и object-position. */
function useCoverMap(ref: React.RefObject<HTMLElement | null>, room: Room) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el); return () => ro.disconnect();
  }, [ref]);
  return useCallback((x: number, y: number) => {
    const { w, h } = box; if (!w || !h) return { left: `${x}%`, top: `${y}%`, visible: true };
    const s = Math.max(w / room.w, h / room.h);
    const iw = room.w * s, ih = room.h * s;
    const ox = (w - iw) * (room.fx / 100), oy = (h - ih) / 2;
    const px = ox + (x / 100) * iw, py = oy + (y / 100) * ih;
    return { left: `${px}px`, top: `${py}px`, visible: px > 8 && px < w - 8 && py > 8 && py < h - 8 };
  }, [box, room]);
}

export function FanHome({ onTry }: { onTry: () => void }) {
  const [roomIdx, setRoomIdx] = useState(() => {
    const saved = readSession(ROOM_KEY); const i = ROOMS.findIndex(r => r.id === saved); return i >= 0 ? i : 0;
  });
  const [visited, setVisited] = useState<Set<string>>(() => new Set([ROOMS[0].id]));
  const [open, setOpen] = useState<string | null>(null);
  const [scan, setScan] = useState<"idle" | "run" | "done">(() => (reducedMotion() || readSession(SCAN_KEY)) ? "done" : "idle");
  const stageRef = useRef<HTMLDivElement | null>(null);
  const room = ROOMS[roomIdx];
  const map = useCoverMap(stageRef, room);

  // Скан пола — один раз за сессию, когда сцена видна.
  useEffect(() => {
    if (scan !== "idle") return;
    const el = stageRef.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect(); setScan("run"); writeSession(SCAN_KEY, "1");
      window.setTimeout(() => setScan("done"), 1600);
    }, { threshold: 0.35 });
    io.observe(el); return () => io.disconnect();
  }, [scan]);

  const goRoom = useCallback((i: number) => {
    if (i === roomIdx || i < 0 || i >= ROOMS.length) return;
    const apply = () => {
      setRoomIdx(i); setOpen(null);
      setVisited(v => new Set(v).add(ROOMS[i].id));
      writeSession(ROOM_KEY, ROOMS[i].id);
    };
    // «Шаг в соседнюю комнату»: старый кадр уходит в сторону движения, новый
    // входит с другой стороны. flushSync — чтобы переход снял уже новую комнату.
    const d = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    if (d.startViewTransition && !reducedMotion()) {
      document.documentElement.dataset.fxDir = i > roomIdx ? "next" : "prev";
      const t = d.startViewTransition(() => flushSync(apply));
      t.finished.finally(() => { delete document.documentElement.dataset.fxDir; });
    } else apply();
  }, [roomIdx]);

  // Клавиатура на сцене: стрелки листают комнаты, Esc закрывает образец.
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") goRoom(roomIdx + 1);
    else if (e.key === "ArrowLeft") goRoom(roomIdx - 1);
    else if (e.key === "Escape") setOpen(null);
  };

  // Свайп по сцене на телефоне.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e: React.TouchEvent) => {
    const t = touch.current; touch.current = null; if (!t) return;
    const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) goRoom(roomIdx + (dx < 0 ? 1 : -1));
  };

  const src = (r: Room, size: "sm" | "lg", ext: "avif" | "jpg") => `/img/home/${r.img}-${size}.${ext}`;
  const openSpot = room.spots.find(s => s.id === open) ?? null;

  return (
    <section className={`fx-hero fx-scan-${scan}${open ? " is-open" : ""}`} aria-label="Квартира: выберите предмет, чтобы примерить у себя">
      <div
        ref={stageRef}
        className="fx-stage"
        onKeyDown={onKey}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setOpen(null); }}
        style={{ "--fx-focus": `${room.fx}%` } as CSSProperties}
      >
        <picture className="fx-photo" key={room.id}>
          <source type="image/avif" srcSet={`${src(room, "sm", "avif")} ${room.w > room.h ? 1200 : 900}w, ${src(room, "lg", "avif")} ${room.w}w`} sizes="100vw" />
          <img
            src={src(room, "sm", "jpg")}
            srcSet={`${src(room, "sm", "jpg")} ${room.w > room.h ? 1200 : 900}w, ${src(room, "lg", "jpg")} ${room.w}w`}
            sizes="100vw" width={room.w} height={room.h} alt={room.alt}
            fetchPriority={roomIdx === 0 ? "high" : "auto"} decoding="async"
          />
        </picture>
        {scan === "run" && (
          <picture className="fx-photo fx-photo--color" aria-hidden="true">
            <source type="image/avif" srcSet={`${src(room, "sm", "avif")} ${room.w > room.h ? 1200 : 900}w, ${src(room, "lg", "avif")} ${room.w}w`} sizes="100vw" />
            <img src={src(room, "sm", "jpg")} alt="" width={room.w} height={room.h} decoding="async" />
          </picture>
        )}
        {scan === "run" && <div className="fx-scanline" aria-hidden="true" />}

        {room.spots.map((s, i) => {
          const p = map(s.x, s.y);
          if (!p.visible) return null;
          return (
            <button
              key={`${room.id}-${s.id}`}
              type="button"
              className={`fx-dot${open === s.id ? " is-open" : ""}`}
              style={{ left: p.left, top: p.top, "--i": i, "--y": s.y } as CSSProperties}
              aria-label={`${s.name}: показать образец`}
              aria-expanded={open === s.id}
              aria-controls="fx-blade"
              onPointerEnter={(e) => { if (e.pointerType === "mouse") setOpen(s.id); }}
              onFocus={() => setOpen(s.id)}
              onClick={() => setOpen(s.id)}
            ><i /></button>
          );
        })}

        {openSpot && (() => {
          const p = map(openSpot.x, openSpot.y);
          const right = openSpot.x > 62;
          const up = openSpot.y > 52;
          return (
            <div
              id="fx-blade"
              key={openSpot.id}
              className={`fx-blade${right ? " to-left" : ""}${up ? " to-up" : ""}`}
              style={{ left: p.left, top: p.top } as CSSProperties}
              role="group"
              aria-label={`Образец: ${openSpot.name}`}
            >
              <span
                className="fx-swatch"
                aria-hidden="true"
                style={{ backgroundImage: `url(/img/home/sw-${room.id}-${openSpot.id}.jpg)` }}
              />
              <button type="button" className="fx-blade-close" aria-label="Закрыть образец" onClick={() => setOpen(null)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
              <span className="fx-blade-body">
                <b>{openSpot.name}</b>
                <span>{openSpot.line}</span>
                <Link to={openSpot.to} className="fx-blade-cta">Примерить у себя</Link>
              </span>
            </div>
          );
        })()}

        <nav className="fx-rooms" aria-label="Комнаты">
          {ROOMS.map((r, i) => (
            <button
              key={r.id}
              type="button"
              className={`fx-room${i === roomIdx ? " is-active" : ""}${visited.has(r.id) ? " is-visited" : ""}`}
              aria-current={i === roomIdx ? "true" : undefined}
              onClick={() => goRoom(i)}
              style={{ "--k": i } as CSSProperties}
            >
              <img src={src(r, "sm", "jpg")} alt="" loading="lazy" decoding="async" style={{ objectPosition: `${r.fx}% 50%` }} />
              <span>{r.name}</span>
            </button>
          ))}
          {SOON.map((n, j) => (
            <span key={n} className="fx-room is-soon" style={{ "--k": ROOMS.length + j } as CSSProperties}>
              <span><em>{String(ROOMS.length + j + 1).padStart(2, "0")}</em>{n}<small>скоро</small></span>
            </span>
          ))}
        </nav>
      </div>
        <div className="fx-tag">
        <h1 className="fx-title">Сначала примерь.<br />Потом купи.</h1>
        <p className="fx-lede">Наведите телефон на комнату: дверь, диван или шкаф встанут в&nbsp;натуральную величину. Прямо в&nbsp;браузере.</p>
        <div className="fx-actions">
          <button type="button" className="fx-btn" onClick={onTry}>Выбрать предмет</button>
          <Link to="/catalog" className="fx-link">Весь каталог</Link>
        </div>
      </div>
    </section>
  );
}

/* ── Веер образцов: категории ─────────────────────────────────────────── */
// Образцы сняты с материалов той же квартиры, что на фото выше.
const SAMPLES: { to: string; name: string; note: string; tex: string }[] = [
  { to: "/entrance",  name: "Входные двери",      note: "Графит",      tex: "lacquer" },
  { to: "/interior",  name: "Межкомнатные двери", note: "Дуб",         tex: "oak" },
  { to: "/furniture", name: "Диваны и кресла",    note: "Бархат",      tex: "walnut" },
  { to: "/kitchen",   name: "Кухни",              note: "Мрамор",      tex: "marble" },
  { to: "/bedroom",   name: "Шкафы и спальни",    note: "Светлый дуб", tex: "ash" },
];

export function SampleFan() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [opened, setOpened] = useState(reducedMotion());
  useEffect(() => {
    if (opened) return;
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOpened(true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el); return () => io.disconnect();
  }, [opened]);
  const n = SAMPLES.length;
  return (
    <section className="fx-samples" id="catalog" aria-labelledby="fx-samples-title">
      <div className="fx-samples-head">
        <h2 id="fx-samples-title" className="fx-h2">Выберите образец.<br />Примерьте у себя.</h2>
        <p className="fx-sub">Двери, мягкая и корпусная мебель от салонов Беларуси. Новые категории появятся вместе с новыми продавцами.</p>
      </div>
      <div ref={ref} className={`fx-fan${opened ? " is-open" : ""}`}>
        {SAMPLES.map((s, i) => (
          <Link
            key={s.to}
            to={s.to}
            className={`fx-strip fx-tex-${s.tex}`}
            style={{ "--a": `${(i - n / 2) * 10}deg`, "--i": i } as CSSProperties}
          >
            <span className="fx-strip-label"><b>{s.name}</b><small>{s.note}</small></span>
            <span className="fx-strip-mat" aria-hidden="true" />
          </Link>
        ))}
        <span className="fx-strip is-soon" style={{ "--a": `${(n - n / 2) * 10}deg`, "--i": n } as CSSProperties}>
          <span className="fx-strip-label"><b>Лестницы, окна, ворота</b><small>скоро</small></span>
        </span>
      </div>
    </section>
  );
}

/* ── Как это работает: реальная запись примерки ─────────────────────────── */
export function HowItWorks() {
  const reduce = reducedMotion();
  return (
    <section className="fx-how" aria-labelledby="fx-how-title">
      <div className="fx-how-film">
        <video src="/video/hero-loop.mp4" poster="/video/hero-poster.jpg" muted loop playsInline autoPlay={!reduce} preload="metadata" aria-label="Ролик: семья примеряет дверь через камеру телефона" />
      </div>
      <div>
        <h2 id="fx-how-title" className="fx-h2">Три шага.<br />Без приложений.</h2>
        <ol className="fx-steps">
          <li><div>Откройте товар на телефоне<span>iPhone или Android, прямо в браузере.</span></div></li>
          <li><div>Наведите камеру на пол или проём<span>Телефон сам найдёт поверхность.</span></div></li>
          <li><div>Предмет стоит у вас в натуральную величину<span>Покажите семье и отправьте заявку продавцу.</span></div></li>
        </ol>
      </div>
    </section>
  );
}

/* ── Продавцам ──────────────────────────────────────────────────────────── */
export function SellersBand() {
  return (
    <section className="fx-sellers" id="business" aria-labelledby="fx-sellers-title">
      <div className="fx-sellers-in">
        <div>
          <h2 id="fx-sellers-title">Продаёте двери или мебель?</h2>
          <p>Покажите товар у покупателя дома. Заявки приходят вам в Telegram сразу, как их отправили.</p>
        </div>
        <Link to="/business" className="fx-btn fx-btn--ghost">Подключить салон</Link>
      </div>
    </section>
  );
}
