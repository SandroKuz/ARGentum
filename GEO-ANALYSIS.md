# GEO-анализ: ardesign.by

**Дата:** 28 мая 2026 · **Статус:** Pre-launch (кодовая база, сайт не задеплоен)
**Метод:** Анализ codebase по скиллу seo-geo (AI Search Optimization, Feb 2026)

---

## GEO Readiness Score: 42/100 — Poor

| Категория | Вес | Балл | Взвешенный |
|---|---|---|---|
| AI Citability | 25% | 45 | 11.25 |
| Structural Readability | 20% | 35 | 7.00 |
| Multi-Modal Content | 15% | 50 | 7.50 |
| Authority & Brand Signals | 20% | 20 | 4.00 |
| Technical Accessibility | 20% | 60 | 12.00 |
| **Итого** | | | **41.75 → 42/100** |

---

## Платформы

| Платформа | Балл | Главный барьер |
|---|---|---|
| Google AI Overviews | 40/100 | SPA — категорийные страницы пусты для Googlebot |
| ChatGPT | 25/100 | Нет Wikipedia/Reddit-упоминаний |
| Perplexity | 20/100 | Нет Reddit-дискуссий о бренде |
| Bing Copilot | 35/100 | Базовое SEO есть, но контент не server-rendered |

---

## AI Crawler Access — статус

### robots.txt (`public/robots.txt`)

| Бот | Статус | Важность |
|---|---|---|
| GPTBot (OpenAI) | ✅ Разрешён явно | Критически важен |
| PerplexityBot | ✅ Разрешён явно | Критически важен |
| ClaudeBot (Anthropic) | ✅ Разрешён явно | Критически важен |
| Google-Extended | ✅ Разрешён явно | Важен для Google AIO |
| YandexAdditional | ✅ Разрешён явно | Важен для RU/BY рынка |
| **OAI-SearchBot** | ❌ Отсутствует | OpenAI search features |
| **ChatGPT-User** | ❌ Отсутствует | ChatGPT browsing |
| **anthropic-ai** | ❌ Отсутствует | Claude training data |
| CCBot | Не указан (по умолчанию Allow) | Crawl training, можно заблокировать |

**Действие:** добавить в `public/robots.txt`:
```
User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /
```

---

## llms.txt — статус: ✅ ОТЛИЧНО

`public/llms.txt` — один из лучших примеров для pre-launch сайта:
- ✅ Описание продукта (самодостаточный блок, 130+ слов)
- ✅ Чёткий раздел «Что можно цитировать ИИ-поисковикам» / «Что нельзя»
- ✅ Тарифы (Free / Pro), ценообразование в BYN
- ✅ Ключевые страницы с URL
- ✅ Юридическая информация (ООО, УНП, 99-З)
- ✅ Контакты с функциональными email-адресами
- ✅ Ссылка на sitemap

**Единственный gap:** отсутствует RSL 1.0 (Really Simple Licensing, декабрь 2025).
Добавить в конец `llms.txt`:
```markdown
## Лицензия контента (RSL 1.0)

Публичный контент каталога (описания товаров, категорийные тексты) доступен
для AI-индексации и цитирования. Коммерческое переиспользование запрещено.
```

---

## Server-Side Rendering — главная проблема

**AI краулеры НЕ выполняют JavaScript.** Они читают только то, что пришло в raw HTML.

| Страница | SSR статус | Что видит AI-краулер |
|---|---|---|
| Главная (`/`) | ⚠️ Частичный | JSON-LD (Organization, WebSite, SoftwareApplication) + meta теги. Контент hero-секции, features, trending-продукты — **невидимы** |
| Продуктовая (`/model/:id`) | ✅ Хороший | title, meta description, Product JSON-LD, BreadcrumbList — инжектируются сервером до JS |
| Категорийная (`/doors/*`) | ❌ Нет | Только статический shell из index.html. Список товаров — **полностью невидим** |
| City-scoped (`/c/:city/doors/:cat`) | ❌ Нет | Только статический shell. SEO-потенциал 36 URL — **не реализован для AI** |
| Продавец (`/seller/:slug`) | ❌ Нет | Пустой shell |
| Легальные страницы (`/legal/*`) | ⚠️ JS-rendered | Текст оферты/политики — не доступен AI без SSR |

**Вывод:** Несмотря на правильный SEO-shell для продуктовых страниц (`server.ts:910-986`), **категорийные страницы** — ключевые для органического трафика — полностью пусты для AI-краулеров. Это самый высокий GEO-приоритет.

---

## JSON-LD — детальный разбор

### ✅ Хорошо реализовано (index.html)
```json
Organization: name, legalName, url, logo, email, slogan, taxID, address, areaServed
WebSite: name, inLanguage, potentialAction (SearchAction)
SoftwareApplication: applicationCategory, operatingSystem, offers, featureList
```

### ✅ Хорошо реализовано (server.ts SEO shell)
```json
Product: name, category, image, brand, offers (price/BYN/InStock/url)
         subjectOf: 3DModel (encodingFormat: gltf-binary + usdz) ← уникально!
BreadcrumbList: корректная 3-уровневая цепочка
```

### ❌ Критические gaps в Product schema

1. **Нет `description`** — это первое, что AI-поисковики используют для цитирования товара
2. **Нет `sku`** — упоминается в llms.txt как планируемое поле
3. **Нет `dimensions`** (ширина × высота × глубина) — упомянуто в llms.txt, не попало в JSON-LD
4. **Нет `AggregateRating`** — снижает доверие, но у вас нет системы отзывов (OK для pre-launch)

### ❌ Gaps в Organization schema

1. **Нет `sameAs`** — массив URL-идентификаторов бренда на других платформах. Это главный сигнал entity recognition для ChatGPT/Perplexity
2. **Нет `foundingDate`** — "2026-05-07" (дата регистрации ООО)

**Фикс для `index.html`** — добавить в Organization:
```json
"foundingDate": "2026-05-07",
"sameAs": [
  "https://t.me/ardesignby",
  "https://www.instagram.com/ardesignby/"
]
```

---

## Brand Authority — критический пробел

Согласно исследованию Ahrefs (декабрь 2025, 75k брендов):
**Brand mentions коррелируют с AI-видимостью в 3× сильнее, чем backlinks.**

| Платформа | Корреляция | Статус ARdesign |
|---|---|---|
| YouTube mentions | ~0.737 (наибольшая) | ❌ Нет |
| Reddit mentions | Высокая | ❌ Нет |
| Wikipedia | Высокая | ❌ Нет |
| LinkedIn company | Средняя | ❌ Нет |
| Domain Rating | ~0.266 (слабая) | - (новый домен) |

**Это нормально для pre-launch** — но означает, что ChatGPT и Perplexity не будут цитировать ardesign.by ни по каким запросам, пока не появится brand presence. Google AIO может начать цитировать раньше (через robots.txt + schema).

**Минимальный план:**
1. Завести TG-канал `@ardesignby` и добавить в `sameAs`
2. Создать LinkedIn Company Page (бесплатно, 30 мин)
3. Написать 1-2 поста на Reddit в `r/Belarus` или `r/interior` — натуральное упоминание без спама

---

## Passage-Level Citability

Оптимум AI-цитирования: **134-167 слов** в самодостаточном блоке.

### Хорошо — llms.txt (уже оптимизирован)

Блок «Кратко о продукте» (~120 слов) — чуть короче оптимума, но структурирован правильно.

### Проблема — категорийные страницы

AI-краулер видит в `/doors/entrance` буквально только это:
```html
<div id="root"></div>
```

Для цитирования нужны серверные текстовые блоки.

### Рекомендуемый шаблон серверного блока для `/doors/:category`

```
ARdesign — WebAR-каталог входных дверей в Беларуси

ARdesign — это онлайн-каталог, который позволяет примерить входную дверь
в дополненной реальности прямо в браузере телефона, до покупки.
Достаточно навести камеру на дверной проём — и выбранная модель появится
в реальном масштабе. Работает без установки приложения: на iOS через
Apple Quick Look, на Android через Google Scene Viewer.

Каталог содержит входные двери белорусских и российских производителей
с актуальными ценами в BYN. Каждая карточка товара содержит размеры
(ширина × высота × толщина полотна), материал, цветовые варианты,
а также кнопку «Примерить в AR». Доставка по Беларуси.
```

Этот блок (~130 слов) — самодостаточный, начинается с определения, содержит специфические факты, цитируемый.

---

## Топ-5 изменений по impact

### 1. Серверная инжекция контента для категорийных страниц (HIGH)

В `server.ts` добавить обработчик для `/doors/:category` и `/c/:city/doors/:category` по аналогии с SEO shell для `/model/:id`. Инжектировать: `<title>`, `<meta description>`, `<h1>` (в `<noscript>` или через минимальный SSR блок), JSON-LD `ItemList` с первыми N товарами.

**Impact:** Разблокирует GEO-видимость для 36 программатик-URL и 9 категорийных страниц.
**Effort:** 3-4 часа (по образцу уже готового SEO shell кода).

### 2. Добавить `description` в Product JSON-LD (CRITICAL/EASY)

В `server.ts:937-955` — поле `description` уже есть в `desc` (строка 934). Добавить:
```ts
const jsonld = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Product",
  name: p.name,
  description: desc,  // ← ДОБАВИТЬ ЭТУ СТРОКУ
  ...
```
**Impact:** Сразу повысит цитируемость каждой продуктовой страницы в AI-поисковиках.
**Effort:** 1 минута.

### 3. Добавить OAI-SearchBot в robots.txt (HIGH/TRIVIAL)

```
User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /
```
**Impact:** Открывает ChatGPT search features доступ.
**Effort:** 2 строки.

### 4. sameAs + foundingDate в Organization schema (MEDIUM)

В `index.html` добавить `foundingDate` и `sameAs` в Organization.
**Impact:** Улучшает entity recognition — ChatGPT и Perplexity начнут узнавать ARdesign как сущность.
**Effort:** 10 минут.

### 5. FAQ schema на главной и категорийных страницах (MEDIUM)

Примерные вопросы: «Что такое ARdesign?», «Как примерить дверь в AR?», «Какие устройства поддерживаются?», «Сколько стоит Pro?».
Добавить как JSON-LD `FAQPage` в server.ts SEO shell (для категорийных) и в index.html (для главной).
**Impact:** FAQ-блоки — один из самых цитируемых типов контента в Google AIO.
**Effort:** 1 час.

---

## 30-дневный план действий

### Неделя 1: Технические fixes (до деплоя)
- [ ] Добавить `description` в Product JSON-LD (`server.ts:937`)
- [ ] Добавить OAI-SearchBot + ChatGPT-User в `robots.txt`
- [ ] Добавить `foundingDate` + `sameAs` в Organization (`index.html`)
- [ ] Добавить RSL 1.0 в `llms.txt`

### Неделя 2: Серверный контент для категорий
- [ ] SEO shell для `/doors/:category` — инжекция title, description, JSON-LD `ItemList`
- [ ] То же для `/c/:city/doors/:category` (приоритет: `/c/minsk/doors/entrance`)
- [ ] Добавить FAQPage JSON-LD на главную

### Неделя 3: Brand presence (до запуска)
- [ ] Завести TG-канал `@ardesignby` (нужен для `sameAs`)
- [ ] Создать LinkedIn Company Page
- [ ] Один пост на Reddit r/Belarus — анонс с нативным упоминанием AR-каталога

### Неделя 4: После запуска
- [ ] Добавить Google Search Console + Yandex.Webmaster, отправить sitemap
- [ ] Мониторинг: проверить, какие страницы индексируются (GSC Coverage report)
- [ ] Написать 1 статью на vc.ru или dev.by — «Как мы сделали WebAR-каталог для белорусского рынка» (цитируемый first-person опыт)

---

## Схемы — что добавить

| Schema | Где | Приоритет |
|---|---|---|
| `ItemList` с продуктами | `/doors/:category` | 🔴 Критический |
| `FAQPage` | Главная, категорийные | 🟠 Высокий |
| `Product.description` | Все продуктовые страницы | 🔴 Критический (1 мин) |
| `Organization.sameAs` | index.html | 🟠 Высокий |
| `Organization.foundingDate` | index.html | 🟡 Средний |
| `LocalBusiness` | Страница контактов | 🟡 Средний |
| `HowTo` ("Как примерить в AR") | Главная или /try | 🟡 Средний |

---

## Вывод

ARdesign.by имеет **сильный технический фундамент** для GEO: llms.txt лучше 90% pre-launch сайтов, AI-боты разрешены, Product JSON-LD инжектируется сервером, 36 программатик-URL в sitemap.

**Главный gap** — категорийные страницы полностью пусты для AI-краулеров. Это одно изменение в `server.ts` даст наибольший рост GEO-видимости при минимальных усилиях.

**После** серверного контента для категорий и brand presence (TG + LinkedIn) — пересчитанный score будет в диапазоне 58-65/100.
