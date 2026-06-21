import { Link } from "react-router-dom";

/**
 * DailyVibe — Notion/Linear-style блок «Сегодня примеряем»: ротация по дате,
 * чтобы возвращающийся пользователь видел новое каждый день. Без backend'а —
 * выбор детерминирован по `new Date()` seed → один и тот же контент весь день,
 * другое — завтра. Возвращающаяся аудитория получает feeling of «обновляется».
 */
const STYLES = [
  { mood: "Хюгге",            line: "тёплое дерево и мягкий свет",       cta: "Открыть мебель",    href: "/furniture" },
  { mood: "Японский минимализм", line: "лаконичные линии, светлый дуб",   cta: "Двери",             href: "/interior" },
  { mood: "Скандинавский",    line: "белый ясень, чистые формы",         cta: "Освещение",         href: "/lighting" },
  { mood: "Лофт",             line: "тёмный металл и кирпич",            cta: "Входные двери",     href: "/entrance" },
  { mood: "Современный",      line: "графит, минимум деталей",           cta: "Спальня",           href: "/bedroom" },
  { mood: "Тёплый прованс",   line: "молочный, мягкие текстуры",         cta: "Сантехника",        href: "/bathroom" },
  { mood: "Бохо-эклектика",   line: "натуральные текстуры, спокойные цвета", cta: "Декор",         href: "/decor" },
];

function dayIndex(): number {
  const d = new Date();
  // Стабильный seed на сутки в локальном TZ.
  return (d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % STYLES.length;
}

export function DailyVibe() {
  const pick = STYLES[dayIndex()];
  return (
    <section className="dvibe" aria-label="Стиль дня">
      <div className="dvibe-card">
        <span className="dvibe-eyebrow">Сегодня примеряем</span>
        <p className="dvibe-mood">{pick.mood}</p>
        <p className="dvibe-line">{pick.line}</p>
        <Link to={pick.href} className="dvibe-cta">
          {pick.cta}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12h14M13 5l7 7-7 7" />
          </svg>
        </Link>
      </div>
    </section>
  );
}
