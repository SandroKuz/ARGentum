/**
 * fetch-rendered-html — забирает HTML страницы, отрендеренной с JavaScript.
 *
 * Использование: сайты вроде steelline.by / kerama-marazzi.ru отдают пустой
 * HTML, всё содержимое (название/цена/фото) рисует JS. Обычный `fetch` видит
 * только bare-bones shell → импорт каталога падает. Playwright запускает
 * headless Chromium, ждёт `networkidle` и возвращает финальный HTML.
 *
 * ОБЯЗАТЕЛЬНО: ленивая загрузка через dynamic import. Chromium запускается
 * при первом вызове, переиспользуется на последующих. Это позволяет серверу
 * стартовать быстро даже без установленного Chromium.
 */
import type { Browser } from "playwright";

let cachedBrowser: Browser | null = null;
let cachedBrowserPromise: Promise<Browser | null> | null = null;

/**
 * Ленивая инициализация Chromium. Если playwright/chromium не установлен,
 * возвращаем null — caller перейдёт на обычный fetch-fallback.
 */
async function getBrowser(): Promise<Browser | null> {
  if (cachedBrowser) return cachedBrowser;
  if (cachedBrowserPromise) return cachedBrowserPromise;
  cachedBrowserPromise = (async () => {
    try {
      const { chromium } = await import("playwright");
      cachedBrowser = await chromium.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
      });
      return cachedBrowser;
    } catch (e) {
      console.warn("[playwright] failed to launch Chromium:", (e as Error).message);
      return null;
    }
  })();
  return cachedBrowserPromise;
}

export interface RenderResult {
  html: string;
  /** Финальный URL после редиректов. */
  finalUrl: string;
  /** Лучшая картинка со страницы (og:image / largest <img>). */
  bestImage: string | null;
}

/**
 * Открыть страницу в headless Chromium и вернуть отрендеренный HTML + лучшую
 * картинку (для импорта каталога продавца). Таймаут — 20с.
 */
export async function fetchRenderedHtml(url: string): Promise<RenderResult | null> {
  const browser = await getBrowser();
  if (!browser) return null;
  let ctx: Awaited<ReturnType<Browser["newContext"]>> | null = null;
  try {
    ctx = await browser.newContext({
      // Реальный Chrome UA — bot-UA (ARDesignBot) Cloudflare/Bot Fight Mode
      // блокирует сразу, что валило импорт даже через headless Chromium.
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
      viewport: { width: 1366, height: 900 },
      locale: "ru-RU",
      timezoneId: "Europe/Minsk",
      bypassCSP: true,
      ignoreHTTPSErrors: true,
      extraHTTPHeaders: { "Accept-Language": "ru-RU,ru;q=0.9,en;q=0.8" },
    });
    const page = await ctx.newPage();
    await page.goto(url, { timeout: 20_000, waitUntil: "domcontentloaded" });
    // Доп. 1.5с на ленивую дозагрузку (изображения / lazy-blocks).
    await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});

    const html = await page.content();
    const finalUrl = page.url();
    const bestImage = await page.evaluate(() => {
      const ogEl = document.querySelector('meta[property="og:image"]') as HTMLMetaElement | null;
      const og = ogEl?.content;
      if (og) return og;
      const imgs = Array.from(document.images).filter(i => i.naturalWidth >= 400);
      if (imgs.length === 0) return null;
      imgs.sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight);
      return imgs[0].src;
    });

    return { html, finalUrl, bestImage };
  } catch (e) {
    console.warn("[playwright] render failed:", (e as Error).message);
    return null;
  } finally {
    if (ctx) await ctx.close().catch(() => {});
  }
}

/**
 * Грейсфул-shutdown — вызывать при остановке сервера, чтобы Chromium
 * не оставался зомби-процессом.
 */
export async function closeBrowser(): Promise<void> {
  if (cachedBrowser) {
    await cachedBrowser.close().catch(() => {});
    cachedBrowser = null;
    cachedBrowserPromise = null;
  }
}
