# SEO / GEO — что сделано и что честно НЕ автоматизируется

> Запрос: «встроенная SEO-оптимизация, SSR, авто-индексация в Google/Yandex/
> ChatGPT/Claude/Perplexity, SEO-аудит по кнопке с авто-фиксом, Semrush».
> Ниже — что отгружено (Парето 20%/80%) и что отклонено/отложено с причиной.
> Без театра: где «кнопки» не существует физически — так и написано.

## ✅ Отгружено

### 1. Structured data (JSON-LD) — главный рычаг AI-цитируемости

ChatGPT / Perplexity / Google AIO / Claude при ответах сильно весят
schema.org разметку. Было: **0 блоков**. Стало:

- **Статический граф** в `index.html` `<head>` (всегда в raw HTML, краулеры
  читают до запуска JS): `Organization` (ООО АйСоур, УНП 291943813, Брест,
  slogan) + `WebSite` (+ SearchAction) + `SoftwareApplication` (offer 19 BYN).
- **Per-product инъекция** server-side (`server.ts` SEO shell): для
  `/m/:id` и `/model/:id` в статический shell вставляются корректные
  `<title>`, `<meta description>`, OG-теги, `Product` + `BreadcrumbList`
  JSON-LD с реальными name/price/category/manufacturer из БД. HTML-escape
  на всех полях из БД (защита от XSS-инъекции в shell).

### 2. «SSR для SEO» — честный 80/20 без переписывания на full SSR

Мы НЕ server-render-им React-дерево (это недели работы при 0 трафика).
Мы инжектим только SEO-критичное (meta + JSON-LD) в статический shell
server-side. Краулер получает корректные данные ДО JS; человек получает
обычный SPA с гидрацией поверх. Это стандартная pre-SSR техника
(«dynamic rendering for metadata»). Полный SSR — DEFERRED, trigger:
>1k organic visitors/нед (см. `CLAUDE.md` rejected/deferred).

### 3. `npm run seo:audit` — аудит «по одной кнопке»

```
npm run seo:audit            # отчёт по dist/ + static
npm run seo:audit -- --fix   # + авто-фикс безопасного детерминированного субсета
npm run seo:audit -- --url https://ardesign.by   # аудит живого origin
```

Проверяет: длину title/description, canonical, OG, twitter-card,
наличие+валидность JSON-LD, robots AI-bot allowlist, Sitemap-директиву,
llms.txt, число H1. **Авто-фиксит** только детерминированно-безопасное
(Sitemap-директива в robots, недостающие AI-bot allow-строки). Субъективное
(тонкий контент, keyword-таргетинг) — РЕПОРТИТ, не переписывает молча
(это работа `geo-content`/`seo-content-brief` skills с человеком).
Честно: «фикс всего в один клик» — это overpromise; скрипт чинит
детерминированное, остальное показывает с severity.

### 4. `npm run seo:indexnow` — реальная авто-индексация (Yandex + Bing)

```
npm run seo:indexnow                          # все URL из sitemap
npm run seo:indexnow -- --url https://...      # один URL
```

IndexNow-протокол: бесплатно, мгновенно, без авторизации. Один ping
на api.indexnow.org + yandex.com/indexnow веером уходит в Yandex/Bing/
Seznam/Naver. Генерит key-proof файл `public/<key>.txt` на первом запуске.

## ⚠️ Честно про «авто-индексацию в Google/ChatGPT/Claude/Perplexity»

| Движок | Можно ли «отправить URL»? | Что реально работает |
|---|---|---|
| **Yandex** | ✅ IndexNow | `npm run seo:indexnow` (отгружено) |
| **Bing** | ✅ IndexNow | то же |
| **Google** | ❌ нет IndexNow | Search Console + Indexing API (нужен OAuth service-account ключ = секрет; setup описан ниже, не автоматизирован) |
| **ChatGPT** | ❌ нет submit API | краулит GPTBot — рычаг: llms.txt + robots allowlist + JSON-LD (всё отгружено) |
| **Claude** | ❌ нет submit API | краулит ClaudeBot — то же |
| **Perplexity** | ❌ нет submit API | краулит PerplexityBot — то же |

**Нет такой кнопки «запушить страницу в ChatGPT».** Кто говорит обратное —
продаёт театр. AI-движки краулят; рычаги — `llms.txt` (есть, 3 KB),
`robots.txt` AI-bot allowlist (GPTBot/ClaudeBot/PerplexityBot/Google-Extended —
есть), structured data (теперь есть), и цитируемость на сторонних
ресурсах. Всё, что можно сделать кодом — сделано.

### Google Indexing API (ручной setup, не автоматизирован — нужен секрет)

1. GCP project → enable Indexing API
2. Service account → JSON key (это секрет, НЕ в репо)
3. Добавить service-account email как owner в Search Console
4. (опц.) добавить ключ в `.env.production` как `GOOGLE_INDEXING_KEY` и
   расширить `scripts/seo-indexnow.ts` (TODO когда есть GCP-проект)

Google и так рендерит JS SPA с 2019 + читает наш sitemap.xml + JSON-LD —
Indexing API ускоряет, но не критичен pre-launch.

## ❌ Отклонено

- **Semrush integration** — paid SaaS, нужен платный ключ, cost-блокер
  для solo pre-launch с 0 трафика. Есть бесплатные `geo-audit`/`seo-audit`
  skills + `npm run seo:audit`. Revisit при revenue + organic traffic.
- **Claude Managed Agents** — Совет уже отклонил ($0.08/ч + Python runtime).

## Взаимодействие с CLOSED_BETA

Пока `CLOSED_BETA=1` (до БелГИЭ confirmation — premortem Risk #7), все
HTML-роуты, включая `/m/:id`, отдают Coming Soon. SEO-инъекция и индексация
активируются автоматически когда снимешь флаг на public launch. Это
правильный sequencing — не индексируемся до регистрации.

## Чек-лист на public launch (когда снимаешь CLOSED_BETA)

1. `npm run build && npm run seo:audit` → 0 errors
2. Проверить `https://ardesign.by/model/<id>` отдаёт Product JSON-LD (curl + grep)
3. `npm run seo:indexnow` → задеплоить `public/<key>.txt`, проверить доступность
4. Google Search Console: добавить property, отправить sitemap.xml
5. Yandex.Webmaster: добавить сайт, подтвердить (VITE_YANDEX_VERIFY)
6. Проверить llms.txt актуален (`https://ardesign.by/llms.txt`)
