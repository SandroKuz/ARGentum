/**
 * og-card.ts — серверная генерация branded share-card (1200×630 JPEG).
 *
 * Зачем: Telegram, VK, WhatsApp, Twitter тащат preview через OG-image meta-тег.
 * SVG в OG ненадёжен (ряд клиентов его не рендерит → серый квадрат). Делаем
 * JPEG через sharp — стопроцентная совместимость с любой платформой.
 *
 * Композиция:
 *   1. category-cover (или thumbnail если есть) — фон
 *   2. coral gradient veil для читаемости текста
 *   3. ARdesign логотип + название бренда — верхний-левый угол
 *   4. название товара + цена + размеры — большим шрифтом по центру
 *   5. ardesign.by + AR-метка — нижний-правый
 *
 * Кэш: 1 час in-memory (Map) — для одной модели в час обращений мало,
 * sharp-композиция занимает ~50 ms. Можно перенести в R2 позже, но
 * пока in-memory достаточно. Inval'ится при перезапуске сервиса.
 */
// sharp 0.35 has a quirky package.json "exports" field that hides its
// shipped .d.ts from TS module resolution. Types are bundled — just import
// with a permissive shape (we use a narrow surface: resize/composite/jpeg).
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — sharp ships .d.ts behind package.json "exports"; resolution
// differs between local/CI, so suppress without erroring when types ARE found.
import sharp from "sharp";
import { promises as fs } from "fs";

// Minimal Sharp shape we use — keeps tsc happy without the full d.ts.
interface SharpChain {
  resize: (w: number, h: number, opts?: object) => SharpChain;
  composite: (layers: Array<{ input: Buffer; top?: number; left?: number }>) => SharpChain;
  jpeg: (opts: object) => SharpChain;
  toBuffer: () => Promise<Buffer>;
}
const sharpFn = sharp as unknown as ((input?: Buffer | object, opts?: object) => SharpChain);
import path from "path";

const W = 1200;
const H = 630;

// Cache: productId → { jpeg, ts }
const cache = new Map<number, { jpeg: Buffer; ts: number }>();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

interface CardInput {
  productId: number;
  productName: string;
  price: number;           // BYN
  manufacturer?: string;
  category: string;
  thumbnailPath?: string;  // абсолютный URL или путь относительно public/
  publicDir: string;       // путь к public/ для resolve локальных файлов
}

/** Map category slug → filename SVG обложки в public/categories/. */
function categoryArtPath(category: string, publicDir: string): string {
  const slug = category in CATEGORY_ALIAS ? CATEGORY_ALIAS[category as keyof typeof CATEGORY_ALIAS] : category;
  return path.join(publicDir, "categories", `${slug}.svg`);
}

const CATEGORY_ALIAS: Record<string, string> = {
  entrance: "entrance",
  interior: "entrance", // межкомнатные → та же обложка дверей
  furniture: "furniture",
  bedroom:  "bedroom",
  office:   "office",
  outdoor:  "outdoor",
  decor:    "decor",
  lighting: "decor",
};

/** Resolve thumbnail: если HTTPS — fetch, если относительный — public/. */
async function loadBackground(input: CardInput): Promise<Buffer | null> {
  // 1. Реальный thumbnail приоритет
  if (input.thumbnailPath) {
    if (input.thumbnailPath.startsWith("http")) {
      try {
        const r = await fetch(input.thumbnailPath, { signal: AbortSignal.timeout(4000) });
        if (r.ok) return Buffer.from(await r.arrayBuffer());
      } catch { /* fall through */ }
    } else if (input.thumbnailPath.startsWith("/")) {
      try {
        return await fs.readFile(path.join(input.publicDir, input.thumbnailPath.slice(1)));
      } catch { /* fall through */ }
    }
  }
  // 2. Fallback — category cover
  try {
    return await fs.readFile(categoryArtPath(input.category, input.publicDir));
  } catch { /* fall through */ }
  return null;
}

/** Build SVG-overlay со всем текстом + лого + бренд-pill. */
function buildOverlaySvg(input: CardInput): string {
  const esc = (s: string) => s
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  const name = esc(input.productName).slice(0, 60);
  const priceStr = input.price > 0 ? `${input.price.toLocaleString("ru-BY")} BYN` : "По запросу";
  const mfr = input.manufacturer ? esc(input.manufacturer) : "ARdesign";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="veil" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%"  stop-color="#06070d" stop-opacity="0.40"/>
        <stop offset="55%" stop-color="#06070d" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="#06070d" stop-opacity="0.92"/>
      </linearGradient>
      <linearGradient id="coralGlow" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%"  stop-color="#ff6f61" stop-opacity="0.0"/>
        <stop offset="100%" stop-color="#ff6f61" stop-opacity="0.22"/>
      </linearGradient>
      <linearGradient id="coralPill" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%"  stop-color="#ff6f61"/>
        <stop offset="100%" stop-color="#e8432f"/>
      </linearGradient>
    </defs>

    <!-- 1. Veil over background photo for readability -->
    <rect width="${W}" height="${H}" fill="url(#veil)"/>
    <rect width="${W}" height="${H}" fill="url(#coralGlow)"/>

    <!-- 2. Brand mark + name (top-left) — coral PortalMark + Outfit wordmark -->
    <g transform="translate(56,56)">
      <!-- Coral aperture portal — упрощённая версия PortalMark v3 -->
      <rect width="56" height="56" rx="14" fill="#ff6f61"/>
      <rect x="6" y="6" width="44" height="44" rx="10" fill="#0b0e18"/>
      <circle cx="28" cy="28" r="13" fill="none" stroke="#ff6f61" stroke-width="3"/>
      <circle cx="28" cy="28" r="5" fill="#ff6f61"/>

      <text x="74" y="24" fill="#fff" font-family="Outfit,Inter,sans-serif" font-size="22" font-weight="700" letter-spacing="-0.01em">ARdesign</text>
      <text x="74" y="46" fill="rgba(245,247,252,0.65)" font-family="Inter,sans-serif" font-size="14" font-weight="500" letter-spacing="0.02em">Примерь в браузере · без приложений</text>
    </g>

    <!-- 3. Product info — large name + price -->
    <text x="56" y="430" fill="#fff" font-family="Outfit,Inter,sans-serif" font-size="60" font-weight="800" letter-spacing="-0.02em">${name}</text>
    <text x="56" y="478" fill="rgba(245,247,252,0.78)" font-family="Inter,sans-serif" font-size="22" font-weight="500">${mfr}</text>
    <text x="56" y="552" fill="#ff8a7e" font-family="Outfit,Inter,sans-serif" font-size="44" font-weight="800" letter-spacing="-0.01em">${priceStr}</text>

    <!-- 4. ardesign.by + AR pill (bottom-right) -->
    <g transform="translate(${W - 56},${H - 56})">
      <rect x="-200" y="-44" width="200" height="44" rx="22" fill="url(#coralPill)"/>
      <text x="-100" y="-15" text-anchor="middle" fill="#fff" font-family="Outfit,Inter,sans-serif" font-size="18" font-weight="700">Примерь у себя →</text>
    </g>
    <text x="${W - 56}" y="${H - 16}" text-anchor="end" fill="rgba(245,247,252,0.55)" font-family="Inter,sans-serif" font-size="14" font-weight="500">ardesign.by</text>
  </svg>`;
}

/**
 * Build branded share card (1200×630 JPEG). Кэшируется на час.
 * publicDir — абсолютный путь к каталогу public/ (для fallback-обложек).
 */
export async function buildShareCard(input: CardInput): Promise<Buffer> {
  const cached = cache.get(input.productId);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.jpeg;
  }

  // 1. Подложка
  const bgRaw = await loadBackground(input);
  let bg: SharpChain;
  if (bgRaw) {
    bg = sharpFn(bgRaw, { failOn: "none" }).resize(W, H, { fit: "cover", position: "center" });
  } else {
    // dark gradient fallback — coral, без фото
    bg = sharpFn({
      create: { width: W, height: H, channels: 3, background: { r: 11, g: 14, b: 24 } },
    });
  }

  // 2. Overlay
  const overlay = Buffer.from(buildOverlaySvg(input));

  // 3. Composite + JPEG
  const jpeg = await bg
    .composite([{ input: overlay, top: 0, left: 0 }])
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();

  cache.set(input.productId, { jpeg, ts: Date.now() });
  return jpeg;
}

/** Сбросить кэш одного товара — вызывать когда товар отредактирован. */
export function invalidateShareCard(productId: number): void {
  cache.delete(productId);
}

// ════════════════════════════════════════════════════════════════════════════
// Landing share-cards (home / business / try) — share при launch на VK/TG/PH RU.
// Для лендингов нет «товара» с фото — используем категорийную обложку или
// плотный тёмный gradient в качестве фона. Тот же sharp pipeline, тот же шрифт-
// стек, единый brand-look — карточка homepage визуально парная карточке товара.
// ════════════════════════════════════════════════════════════════════════════

export type LandingPage = "home" | "business" | "try";

interface LandingPreset {
  heading: string;     // главный заголовок (huge)
  sub: string;         // подзаголовок (medium)
  pill: string;        // bottom-right pill text
  bgCategory: string;  // какой category-cover использовать как подложку
}

const LANDING_PRESETS: Record<LandingPage, LandingPreset> = {
  home:     { heading: "Сначала примерь.\nПотом купи.",       sub: "Любая вещь у тебя дома — прямо из браузера",         pill: "Открыть каталог →",   bgCategory: "entrance" },
  business: { heading: "Магазин\nс примеркой в браузере",     sub: "Подключи свой каталог — покупатели примеряют сразу",  pill: "Стать партнёром →",  bgCategory: "furniture" },
  try:      { heading: "Сфоткай вещь —\nи она у тебя дома",   sub: "Загрузи фото, примерь у себя. Бесплатно, без приложений", pill: "Попробовать →",  bgCategory: "decor" },
};

// Кэш отдельный — int-ключ не подходит, используем string-key Map.
const landingCache = new Map<LandingPage, { jpeg: Buffer; ts: number }>();

function buildLandingOverlaySvg(preset: LandingPreset): string {
  const escLine = (s: string) => s
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // Простое разбиение heading на строки по \n — multi-line tspan.
  const lines = preset.heading.split("\n").map(escLine);
  const tspans = lines.map((l, i) =>
    `<tspan x="56" dy="${i === 0 ? 0 : 78}">${l}</tspan>`,
  ).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="veil" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%"  stop-color="#06070d" stop-opacity="0.55"/>
        <stop offset="60%" stop-color="#06070d" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#06070d" stop-opacity="0.96"/>
      </linearGradient>
      <linearGradient id="coralGlow" x1="1" y1="0" x2="0" y2="1">
        <stop offset="0%"  stop-color="#ff6f61" stop-opacity="0.28"/>
        <stop offset="80%" stop-color="#ff6f61" stop-opacity="0.0"/>
      </linearGradient>
      <linearGradient id="coralPill" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%"  stop-color="#ff6f61"/>
        <stop offset="100%" stop-color="#e8432f"/>
      </linearGradient>
    </defs>

    <rect width="${W}" height="${H}" fill="url(#veil)"/>
    <rect width="${W}" height="${H}" fill="url(#coralGlow)"/>

    <!-- Brand mark + wordmark + tagline -->
    <g transform="translate(56,56)">
      <rect width="56" height="56" rx="14" fill="#ff6f61"/>
      <rect x="6" y="6" width="44" height="44" rx="10" fill="#0b0e18"/>
      <circle cx="28" cy="28" r="13" fill="none" stroke="#ff6f61" stroke-width="3"/>
      <circle cx="28" cy="28" r="5" fill="#ff6f61"/>
      <text x="74" y="24" fill="#fff" font-family="Outfit,Inter,sans-serif" font-size="22" font-weight="700" letter-spacing="-0.01em">ARdesign</text>
      <text x="74" y="46" fill="rgba(245,247,252,0.65)" font-family="Inter,sans-serif" font-size="14" font-weight="500" letter-spacing="0.02em">Примерь в браузере · без приложений</text>
    </g>

    <!-- Main heading + sub -->
    <text x="56" y="288" fill="#fff" font-family="Outfit,Inter,sans-serif" font-size="72" font-weight="800" letter-spacing="-0.025em">${tspans}</text>
    <text x="56" y="${preset.heading.includes("\n") ? 510 : 432}" fill="rgba(245,247,252,0.82)" font-family="Inter,sans-serif" font-size="26" font-weight="500">${escLine(preset.sub)}</text>

    <!-- Bottom-right pill + ardesign.by -->
    <g transform="translate(${W - 56},${H - 56})">
      <rect x="-260" y="-44" width="260" height="44" rx="22" fill="url(#coralPill)"/>
      <text x="-130" y="-15" text-anchor="middle" fill="#fff" font-family="Outfit,Inter,sans-serif" font-size="18" font-weight="700">${escLine(preset.pill)}</text>
    </g>
    <text x="${W - 56}" y="${H - 16}" text-anchor="end" fill="rgba(245,247,252,0.55)" font-family="Inter,sans-serif" font-size="14" font-weight="500">ardesign.by</text>
  </svg>`;
}

/**
 * Build branded share card для лендинга (home/business/try) — 1200×630 JPEG.
 * Кэшируется на час, тот же sharp pipeline что и для product cards.
 */
export async function buildLandingShareCard(page: LandingPage, publicDir: string): Promise<Buffer> {
  const cached = landingCache.get(page);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.jpeg;
  }
  const preset = LANDING_PRESETS[page];

  // 1. Подложка — category cover в качестве визуального фона
  let bg: SharpChain;
  try {
    const bgRaw = await fs.readFile(categoryArtPath(preset.bgCategory, publicDir));
    bg = sharpFn(bgRaw, { failOn: "none" }).resize(W, H, { fit: "cover", position: "center" });
  } catch {
    // Fallback — тёмный gradient, если категорийная обложка не найдена
    bg = sharpFn({ create: { width: W, height: H, channels: 3, background: { r: 11, g: 14, b: 24 } } });
  }

  // 2. Overlay со всем текстом
  const overlay = Buffer.from(buildLandingOverlaySvg(preset));

  // 3. Композит → JPEG
  const jpeg = await bg
    .composite([{ input: overlay, top: 0, left: 0 }])
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();

  landingCache.set(page, { jpeg, ts: Date.now() });
  return jpeg;
}
