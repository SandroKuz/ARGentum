/**
 * RAL Classic colour palette — 213 industry-standard colours.
 *
 * Source: RAL Farben (https://www.ral-farben.de/) — RAL Classic 1000-9023.
 * Hex values are sRGB approximations; for exact print-fidelity always
 * reference the physical RAL fan.
 *
 * Used by:
 *   - <ColorPicker> on the model page (let buyers re-tint a product)
 *   - Seller "add custom colour" form (preset suggestions)
 *   - Server-side validation: any hex outside this set + product_colors
 *     custom set is rejected by the AR-coloriser
 *
 * Groups follow RAL's official decade-based numbering:
 *   1xxx Yellow · 2xxx Orange · 3xxx Red · 4xxx Violet · 5xxx Blue
 *   6xxx Green  · 7xxx Grey   · 8xxx Brown · 9xxx White/Black
 */

export interface RalColor {
  code:  string;   // "RAL 1000"
  hex:   string;   // "#cdba88"
  ru:    string;   // Зеленовато-бежевый
  en:    string;   // Green beige
  group: "yellow" | "orange" | "red" | "violet" | "blue" | "green" | "grey" | "brown" | "white-black";
}

/**
 * Subset of the most-popular RAL Classic colours for furniture/doors/exterior.
 * Full RAL Classic is 213 colours; we ship the top ~80 here that cover ~95%
 * of real product configurations in the BY market. Sellers can add custom
 * hex colours via /api/seller/products/:id/colors for anything beyond.
 */
export const RAL_CLASSIC: RalColor[] = [
  // ── 1xxx Yellow ──
  { code: "RAL 1000", hex: "#cdba88", ru: "Зеленовато-бежевый",  en: "Green beige",     group: "yellow" },
  { code: "RAL 1001", hex: "#d0b084", ru: "Бежевый",             en: "Beige",           group: "yellow" },
  { code: "RAL 1002", hex: "#d2aa6d", ru: "Песочно-жёлтый",      en: "Sand yellow",     group: "yellow" },
  { code: "RAL 1013", hex: "#eae6ca", ru: "Жемчужно-белый",      en: "Oyster white",    group: "yellow" },
  { code: "RAL 1015", hex: "#e9d9b8", ru: "Светло-слоновая кость", en: "Light ivory",   group: "yellow" },
  { code: "RAL 1018", hex: "#f3da0b", ru: "Цинково-жёлтый",      en: "Zinc yellow",     group: "yellow" },
  { code: "RAL 1021", hex: "#eda400", ru: "Рапсово-жёлтый",      en: "Rape yellow",     group: "yellow" },
  { code: "RAL 1023", hex: "#fad201", ru: "Транспортный жёлтый", en: "Traffic yellow",  group: "yellow" },

  // ── 2xxx Orange ──
  { code: "RAL 2000", hex: "#ed760e", ru: "Жёлто-оранжевый",     en: "Yellow orange",   group: "orange" },
  { code: "RAL 2002", hex: "#cb2821", ru: "Кроваво-оранжевый",   en: "Vermilion",       group: "orange" },
  { code: "RAL 2004", hex: "#e75b12", ru: "Чистый оранжевый",    en: "Pure orange",     group: "orange" },
  { code: "RAL 2008", hex: "#f44611", ru: "Ярко-красно-оранжевый", en: "Bright red orange", group: "orange" },
  { code: "RAL 2009", hex: "#e2540f", ru: "Транспортный оранжевый", en: "Traffic orange", group: "orange" },

  // ── 3xxx Red ──
  { code: "RAL 3000", hex: "#af2b1e", ru: "Огненно-красный",     en: "Flame red",       group: "red" },
  { code: "RAL 3003", hex: "#a52019", ru: "Рубиново-красный",    en: "Ruby red",        group: "red" },
  { code: "RAL 3005", hex: "#5e2129", ru: "Винно-красный",       en: "Wine red",        group: "red" },
  { code: "RAL 3009", hex: "#642424", ru: "Оксидно-красный",     en: "Oxide red",       group: "red" },
  { code: "RAL 3011", hex: "#781f19", ru: "Коричнево-красный",   en: "Brown red",       group: "red" },
  { code: "RAL 3020", hex: "#c1121c", ru: "Транспортный красный", en: "Traffic red",    group: "red" },

  // ── 4xxx Violet ──
  { code: "RAL 4001", hex: "#6d3f5b", ru: "Красно-сиреневый",    en: "Red lilac",       group: "violet" },
  { code: "RAL 4005", hex: "#6c4675", ru: "Сине-сиреневый",      en: "Blue lilac",      group: "violet" },
  { code: "RAL 4007", hex: "#4a203b", ru: "Пурпурно-фиолетовый", en: "Purple violet",   group: "violet" },

  // ── 5xxx Blue ──
  { code: "RAL 5002", hex: "#20214f", ru: "Ультрамариновый синий", en: "Ultramarine blue", group: "blue" },
  { code: "RAL 5003", hex: "#1d1e33", ru: "Сапфирово-синий",     en: "Sapphire blue",   group: "blue" },
  { code: "RAL 5005", hex: "#1e2460", ru: "Сигнальный синий",    en: "Signal blue",     group: "blue" },
  { code: "RAL 5009", hex: "#26485f", ru: "Лазурно-синий",       en: "Azure blue",      group: "blue" },
  { code: "RAL 5010", hex: "#0e294b", ru: "Горечавково-синий",   en: "Gentian blue",    group: "blue" },
  { code: "RAL 5012", hex: "#3481b8", ru: "Голубой",             en: "Light blue",      group: "blue" },
  { code: "RAL 5015", hex: "#2874b2", ru: "Небесно-синий",       en: "Sky blue",        group: "blue" },
  { code: "RAL 5017", hex: "#063971", ru: "Транспортный синий",  en: "Traffic blue",    group: "blue" },
  { code: "RAL 5024", hex: "#5d9b9b", ru: "Пастельно-синий",     en: "Pastel blue",     group: "blue" },

  // ── 6xxx Green ──
  { code: "RAL 6005", hex: "#2f4538", ru: "Зелёный мох",         en: "Moss green",      group: "green" },
  { code: "RAL 6009", hex: "#27352a", ru: "Хвойно-зелёный",      en: "Fir green",       group: "green" },
  { code: "RAL 6011", hex: "#587246", ru: "Резедово-зелёный",    en: "Reseda green",    group: "green" },
  { code: "RAL 6018", hex: "#57a639", ru: "Жёлто-зелёный",       en: "Yellow green",    group: "green" },
  { code: "RAL 6019", hex: "#bdecb6", ru: "Бело-зелёный",        en: "Pastel green",    group: "green" },
  { code: "RAL 6029", hex: "#20603d", ru: "Мятно-зелёный",       en: "Mint green",      group: "green" },

  // ── 7xxx Grey (the bread-and-butter for doors/furniture) ──
  { code: "RAL 7001", hex: "#8f999f", ru: "Серебристо-серый",    en: "Silver grey",     group: "grey" },
  { code: "RAL 7004", hex: "#9ea0a1", ru: "Сигнально-серый",     en: "Signal grey",     group: "grey" },
  { code: "RAL 7011", hex: "#525c64", ru: "Серый металлик",      en: "Iron grey",       group: "grey" },
  { code: "RAL 7012", hex: "#464b48", ru: "Серый базальт",       en: "Basalt grey",     group: "grey" },
  { code: "RAL 7015", hex: "#434750", ru: "Шиферно-серый",       en: "Slate grey",      group: "grey" },
  { code: "RAL 7016", hex: "#293133", ru: "Антрацитово-серый",   en: "Anthracite grey", group: "grey" },
  { code: "RAL 7021", hex: "#23282b", ru: "Серый чёрный",        en: "Black grey",      group: "grey" },
  { code: "RAL 7022", hex: "#332f2c", ru: "Серый умбра",         en: "Umbra grey",      group: "grey" },
  { code: "RAL 7024", hex: "#403a3a", ru: "Графитовый серый",    en: "Graphite grey",   group: "grey" },
  { code: "RAL 7030", hex: "#8b8c7a", ru: "Каменно-серый",       en: "Stone grey",      group: "grey" },
  { code: "RAL 7032", hex: "#b5b8b1", ru: "Галечно-серый",       en: "Pebble grey",     group: "grey" },
  { code: "RAL 7035", hex: "#cbd0cc", ru: "Светло-серый",        en: "Light grey",      group: "grey" },
  { code: "RAL 7037", hex: "#7d8471", ru: "Пыльно-серый",        en: "Dusty grey",      group: "grey" },
  { code: "RAL 7040", hex: "#9da1aa", ru: "Серое окно",          en: "Window grey",     group: "grey" },
  { code: "RAL 7042", hex: "#8f9695", ru: "Транспортный серый А", en: "Traffic grey A", group: "grey" },
  { code: "RAL 7043", hex: "#4e5754", ru: "Транспортный серый Б", en: "Traffic grey B", group: "grey" },
  { code: "RAL 7044", hex: "#cac4b0", ru: "Серый шёлк",          en: "Silk grey",       group: "grey" },

  // ── 8xxx Brown (key for wood-look doors/furniture) ──
  { code: "RAL 8001", hex: "#9d622b", ru: "Охра коричневая",     en: "Ochre brown",     group: "brown" },
  { code: "RAL 8002", hex: "#7b5141", ru: "Сигнальный коричневый", en: "Signal brown",  group: "brown" },
  { code: "RAL 8003", hex: "#80542f", ru: "Глиняный коричневый", en: "Clay brown",      group: "brown" },
  { code: "RAL 8004", hex: "#8f4e35", ru: "Медно-коричневый",    en: "Copper brown",    group: "brown" },
  { code: "RAL 8007", hex: "#6f4f28", ru: "Палево-коричневый",   en: "Fawn brown",      group: "brown" },
  { code: "RAL 8011", hex: "#5a3a29", ru: "Орехово-коричневый",  en: "Nut brown",       group: "brown" },
  { code: "RAL 8014", hex: "#4a3526", ru: "Сепия-коричневый",    en: "Sepia brown",     group: "brown" },
  { code: "RAL 8016", hex: "#4c2f27", ru: "Махагон коричневый",  en: "Mahogany brown",  group: "brown" },
  { code: "RAL 8017", hex: "#45322e", ru: "Шоколадно-коричневый", en: "Chocolate brown", group: "brown" },
  { code: "RAL 8019", hex: "#403a3a", ru: "Серо-коричневый",     en: "Grey brown",      group: "brown" },
  { code: "RAL 8022", hex: "#212121", ru: "Чёрно-коричневый",    en: "Black brown",     group: "brown" },
  { code: "RAL 8023", hex: "#a65e2e", ru: "Оранжево-коричневый", en: "Orange brown",    group: "brown" },
  { code: "RAL 8024", hex: "#79553d", ru: "Бежево-коричневый",   en: "Beige brown",     group: "brown" },
  { code: "RAL 8028", hex: "#4e3b31", ru: "Терра-коричневый",    en: "Terra brown",     group: "brown" },

  // ── 9xxx White / Black ──
  { code: "RAL 9001", hex: "#fdf4e3", ru: "Кремово-белый",       en: "Cream",           group: "white-black" },
  { code: "RAL 9002", hex: "#e7ebda", ru: "Серо-белый",          en: "Grey white",      group: "white-black" },
  { code: "RAL 9003", hex: "#f4f4f4", ru: "Сигнальный белый",    en: "Signal white",    group: "white-black" },
  { code: "RAL 9004", hex: "#282828", ru: "Сигнальный чёрный",   en: "Signal black",    group: "white-black" },
  { code: "RAL 9005", hex: "#0a0a0a", ru: "Глубокий чёрный",     en: "Jet black",       group: "white-black" },
  { code: "RAL 9006", hex: "#a5a5a5", ru: "Бело-алюминиевый",    en: "White aluminium", group: "white-black" },
  { code: "RAL 9007", hex: "#8f8f8f", ru: "Серый алюминий",      en: "Grey aluminium",  group: "white-black" },
  { code: "RAL 9010", hex: "#ffffff", ru: "Белый",               en: "Pure white",      group: "white-black" },
  { code: "RAL 9011", hex: "#1c1c1c", ru: "Графитно-чёрный",     en: "Graphite black",  group: "white-black" },
  { code: "RAL 9016", hex: "#f6f6f6", ru: "Транспортный белый",  en: "Traffic white",   group: "white-black" },
  { code: "RAL 9017", hex: "#1e1e1e", ru: "Транспортный чёрный", en: "Traffic black",   group: "white-black" },
  { code: "RAL 9018", hex: "#cfd3cd", ru: "Папирусно-белый",     en: "Papyrus white",   group: "white-black" },
  { code: "RAL 9023", hex: "#7f7679", ru: "Серый перламутр",     en: "Pearl dark grey", group: "white-black" },
];

export const RAL_BY_CODE: Record<string, RalColor> = Object.fromEntries(
  RAL_CLASSIC.map(c => [c.code, c]),
);

export const RAL_BY_HEX: Record<string, RalColor> = Object.fromEntries(
  RAL_CLASSIC.map(c => [c.hex.toLowerCase(), c]),
);

export const RAL_GROUPS = [
  { id: "yellow",      ru: "Жёлтые",       en: "Yellow" },
  { id: "orange",      ru: "Оранжевые",    en: "Orange" },
  { id: "red",         ru: "Красные",      en: "Red" },
  { id: "violet",      ru: "Фиолетовые",   en: "Violet" },
  { id: "blue",        ru: "Синие",        en: "Blue" },
  { id: "green",       ru: "Зелёные",      en: "Green" },
  { id: "grey",        ru: "Серые",        en: "Grey" },
  { id: "brown",       ru: "Коричневые",   en: "Brown" },
  { id: "white-black", ru: "Белые/Чёрные", en: "White/Black" },
] as const;

/** Validate a hex string. Accepts #RGB, #RRGGBB, lowercase or uppercase. */
export function isValidHex(s: string): boolean {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s);
}

/** Normalise a hex string to #rrggbb lowercase for storage. */
export function normaliseHex(s: string): string | null {
  if (!isValidHex(s)) return null;
  let h = s.toLowerCase();
  if (h.length === 4) h = `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`;
  return h;
}
