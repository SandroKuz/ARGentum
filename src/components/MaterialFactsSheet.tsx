/**
 * MaterialFactsSheet — educational bottom sheet about door materials,
 * dimensions in context, and why AR helps.
 * Triggered from ModelSheet "О двери" button.
 */
import type { Product } from "../types";
import { formatPrice } from "../lib/utils";

interface DoorFact {
  label: string;
  value: string;
  icon: React.ReactNode;
}

function iconDoor() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 20h18" /><rect x="6" y="3" width="12" height="17" rx="1" />
      <circle cx="15" cy="12" r="1" fill="currentColor" />
    </svg>
  );
}
function iconRuler() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21.3 8.7 8.7 21.3c-.39.39-1.02.39-1.41 0L3.7 17.7c-.39-.39-.39-1.02 0-1.41L16.3 3.7c.39-.39 1.02-.39 1.41 0l3.59 3.59c.39.39.39 1.02 0 1.41Z" />
      <path d="m7.5 10.5 2 2" /><path d="m10.5 7.5 2 2" /><path d="m13.5 4.5 2 2" />
    </svg>
  );
}
function iconShield() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}
function iconWave() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12h2.5a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-4a2 2 0 0 1 2-2H22" />
    </svg>
  );
}
function iconAr() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />
    </svg>
  );
}

function getDimensionNote(w: number, h: number, d: number): string {
  const standard = h === 2000 || h === 2100;
  const wide = w >= 900;
  const narrow = w <= 600;
  if (narrow) return `Узкий проём — подходит для ванных, туалетов и кладовых`;
  if (wide) return `Широкий проём — лёгкий занос мебели, панорамный эффект`;
  if (standard) return `Стандартный проём — подходит для 95% квартир и домов`;
  return `Нестандартный размер — уточните у продавца проёмные размеры`;
}

function getMaterialFacts(product: Product): DoorFact[] {
  const isEntrance = product.category === "entrance";
  const wCm = Math.round(product.width_mm / 10);
  const hCm = Math.round(product.height_mm / 10);
  const dMm = product.depth_mm || (isEntrance ? 75 : 40);

  const facts: DoorFact[] = [
    {
      label: "Размеры",
      value: `${wCm} × ${hCm} см, толщина ${dMm} мм`,
      icon: iconRuler(),
    },
    {
      label: "Проём",
      value: getDimensionNote(product.width_mm, product.height_mm, product.depth_mm),
      icon: iconDoor(),
    },
  ];

  if (isEntrance) {
    facts.push(
      {
        label: "Звукоизоляция",
        value: "28–42 дБ — комфортная защита от уличного шума",
        icon: iconWave(),
      },
      {
        label: "Безопасность",
        value: "Стальной лист 1.2–2 мм, многопозиционный замок",
        icon: iconShield(),
      },
    );
  } else {
    facts.push(
      {
        label: "Материал",
        value: "МДФ, массив или экошпон — лёгкий монтаж без подготовки",
        icon: iconDoor(),
      },
      {
        label: "Акустика",
        value: "18–26 дБ — снижение шума между комнатами",
        icon: iconWave(),
      },
    );
  }

  facts.push({
    label: "Зачем AR?",
    value: "Видите реальный цвет и масштаб в вашем интерьере до покупки",
    icon: iconAr(),
  });

  return facts;
}

interface Props {
  product: Product;
  onClose: () => void;
}

export function MaterialFactsSheet({ product, onClose }: Props) {
  const isEntrance = product.category === "entrance";
  const facts = getMaterialFacts(product);

  return (
    <div className="mf-backdrop" onClick={onClose}>
      <div className="mf-sheet" onClick={e => e.stopPropagation()}>
        {/* Handle */}
        <div className="mf-handle" />

        {/* Header */}
        <div className="mf-header">
          <div>
            <h3 className="mf-title">О двери</h3>
            <p className="mf-subtitle">{isEntrance ? "Входная дверь" : "Межкомнатная дверь"} · {formatPrice(product.price)}</p>
          </div>
          <button className="mf-close" onClick={onClose} aria-label="Закрыть">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Facts list */}
        <ul className="mf-list">
          {facts.map(f => (
            <li key={f.label} className="mf-item">
              <span className="mf-item-icon">{f.icon}</span>
              <div className="mf-item-body">
                <span className="mf-item-label">{f.label}</span>
                <span className="mf-item-value">{f.value}</span>
              </div>
            </li>
          ))}
        </ul>

        {/* Tip */}
        <div className="mf-tip">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" />
          </svg>
          <span>
            {isEntrance
              ? "Для входных дверей рекомендуем измерить проём по 3 точкам — проёмы бывают неравномерными"
              : "Межкомнатные двери монтируются в «чистый» проём — с уже поклеенными обоями"}
          </span>
        </div>

        <button className="mf-cta" onClick={onClose}>Закрыть</button>
      </div>
    </div>
  );
}
