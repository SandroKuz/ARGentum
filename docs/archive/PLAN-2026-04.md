# ARGentum — Мастер-план проекта

> Версия: 2026-04-24 | Ветка: `claude/ar-furniture-placement-jGnxo`
> **Репозиторий: https://github.com/SandroKuz/ARGentum** (НЕ DesignAR — это алиас прокси)

---

## % Готовности проекта

```
Технический MVP (для beta-теста):   █████████████████░░░  83%
К production-запуску:               █████████████░░░░░░░  63%
```

| Категория | Вес | Готово | Вклад |
|-----------|-----|--------|-------|
| AR/3D pipeline + GLB компрессия (−94.8%) | 15% | 95% | 14.2% |
| Frontend/UX (каталог, AR-вьювер, дашборд) | 15% | 78% | 11.7% |
| Backend/API (6 роутеров, Zod валидация) | 15% | 85% | 12.7% |
| Безопасность (JWT, CSP, audit, EarlyBird CI) | 10% | 92% | 9.2% |
| Инфраструктура (Docker, Railway, Cloudflare) | 10% | 75% | 7.5% |
| Юридика RB (БелГИЭ, реестр, кассовое ПО) | 15% | 15% | 2.2% |
| Платежи (BePaid/ЕРИП) | 10% | 5% | 0.5% |
| Тесты E2E (Playwright: 4 spec, 631 стр) | 5% | 75% | 3.7% |
| Маркетинг/SEO (JSON-LD Product, OG теги) | 5% | 50% | 2.5% |
| **ИТОГО** | 100% | — | **64.2%** |

**Для технического beta-запуска (без платежей и юридики):** ~83%

---

## Статус проекта прямо сейчас

| Блок | Готово | Статус |
|------|--------|--------|
| React 19 + Vite 6 + Tailwind 4 | ✅ | Production-ready |
| Express + SQLite backend (роуты разделены) | ✅ | Zod валидация на auth |
| JWT + bcrypt(12) + HttpOnly cookie + rate-limit | ✅ | Безопасно |
| WebAR (@google/model-viewer 4.1) | ✅ | Работает на iOS/Android |
| GLB компрессия (meshopt + WebP) | ✅ | 31.6 MB → 1.6 MB (−94.8%) |
| CI (TS + audit + bundle + EarlyBird scan) | ✅ | Зелёный |
| CSP + Helmet | ✅ | WASM-eval для model-viewer |
| Zod валидация (auth register/login) | ✅ | consent обязателен (99-З) |
| Cloudflare _headers + Nginx config | ✅ | Готово к деплою |
| Railway / Docker деплой | ✅ | Конфиг готов |
| Реальные GLB-модели (6 дверей, Meshy AI + manual) | ✅ | Загружены + thumbnails |
| Catalog thumbnails (lazy loading) | ✅ | Реальные фото вместо SVG |
| Удаление аккаунта (99-З ст. 10) | ✅ | DELETE /api/auth/account |
| Claude Skills (pr-review, perf, deps, playwright) | ✅ | .claude/skills/ |
| UX — AR-pill синяя, цена жирная, H1 на страницах | ✅ | Каталог + Dashboard |
| Playwright E2E (auth + catalog + dashboard + api) | ✅ | 4 spec, 631 стр, CI job зелёный |
| JSON-LD Product schema (SEO / Google Shopping) | ✅ | ModelPage + Organization/WebSite на home |
| Платёжная интеграция (BePaid/ЕРИП) | ❌ | Stub — Sprint 2 |
| Регистрация в БелГИЭ + Торговый реестр + НЦЗПД | ❌ | Юридическая часть |
| Кассовое ПО (обязательно с 01.07.2025) | ❌ | Нужно до запуска (или BePaid/ЕРИП покрывает) |
| CORS origin pinning (ardesign.by prod) | ⚠️ | Env var готов, нужен prod URL |

---

## 📱 Как протестировать на СВОЁМ телефоне (прямо сейчас)

### Вариант A — ngrok (рекомендуется, 1 команда)

```bash
# Установить ngrok: https://ngrok.com/download
# На своём компьютере (не в этом редакторе):

# 1. Запустить бэкенд
npx tsx server.ts &

# 2. Запустить фронтенд
npm run dev &

# 3. Создать публичный туннель
npx ngrok http 5173

# Откроет URL вида: https://abc123.ngrok.io
# Открыть на телефоне — работает AR!
```

### Вариант B — localtunnel (без регистрации)

```bash
npx localtunnel --port 5173 --subdomain ardesign-demo
# URL: https://ardesign-demo.loca.lt
```

### Вариант C — Railway (постоянный деплой, бесплатно)

```bash
# 1. Зарегистрироваться на railway.app
# 2. Установить CLI:
npm install -g @railway/cli
railway login

# 3. Деплой (в папке проекта):
railway up

# Railway автоматически: 
# - собирает Docker образ из Dockerfile
# - запускает server.ts
# - создаёт публичный HTTPS URL
# - SQLite хранится в /data (persistent volume)
```

> ⚠️ Vercel НЕ подходит для этого проекта — serverless функции не поддерживают SQLite
> (файловая система ephemeral, база сбрасывается при каждом cold start).
> Railway/Render/VPS — правильный выбор.

---

## 🌐 Cloudflare CDN — настройка (5 минут)

Файл `public/_headers` уже создан — Cloudflare Pages подхватит автоматически.

Для VPS:
```bash
# 1. Зарегистрироваться на cloudflare.com (бесплатно)
# 2. Добавить сайт ardesign.by
# 3. Сменить NS-серверы домена .by на cloudflare
# 4. В DNS: A-запись → IP вашего VPS
# 5. Включить "Proxy" (оранжевое облако) → CDN включён
# 6. Nginx конфиг: scripts/nginx.conf уже готов

# Что получаете БЕСПЛАТНО:
# - DDoS защита (Cloudflare shields 50M+ req/day)
# - SSL автоматически (без certbot)
# - CDN в 300+ городах мира
# - Кэширование статики /assets/* (immutable, 1 год)
# - GLB модели кэшируются 7 дней глобально
# - Analytics (реальные посетители, без cookies)
```

---

## 🏛️ Законодательство Беларуси — чеклист (критично!)

### До запуска ОБЯЗАТЕЛЬНО:

| # | Действие | Срок | Штраф за нарушение |
|---|----------|------|--------------------|
| 1 | ИП зарегистрирован в РБ, ОКЭД **62.01** (программирование → УСН 6%) | До торговли | — |
| 2 | Домен .by зарегистрирован | ✅ есть | — |
| 3 | **Хостинг у белорусского провайдера** (hoster.by, avidex.by) | До БелГИЭ | — |
| 4 | **Регистрация сайта в БелГИЭ** [belgie.by](https://belgie.by) — **бесплатно** | 15 кал. дней | 10–25 БВ (≈400–1 000 BYN) |
| 5 | **Включение в Торговый реестр** (МАРТ) — если продаёте товары | **до 30.06.2026** | 10–25 БВ |
| 6 | Публичная оферта с УНП, условиями возврата | До торговли | Штраф МАРТ |
| 7 | Политика конфиденциальности (ответ ≤5 раб. дней, данные ≤15 дней) ✅ | До торговли | до 8 000 BYN (ст. 23.7 КоАП) |
| 8 | **Cookie-баннер** с 3 опциями ✅ | До торговли | до 2 000 BYN |
| 9 | Договор эквайринга с банком (BePaid / ЕРИП) | После БелГИЭ | — |
| 10 | Кассовое ПО — **НЕ нужно** при ЕРИП/WebPay (разъяснение МНС 24.02.2025) | — | — |

### Налогообложение ИП (2026):
- **УСН 6%** — доступна для ИП с ОКЭД **62.01** (компьютерное программирование)
- Лимит выручки УСН: **3 735 000 BYN/год**
- Декларация: раз в квартал, до 20-го числа следующего месяца
- ИП с 01.01.2026: ограниченный перечень видов деятельности — IT (62.01) **остаётся** в перечне
- При позиционировании как SaaS-услуга вместо программирования — уточнить в МНС

### Защита ПД (Закон № 99-З, актуально апрель 2026):
- Чекбокс согласия ✅ уже реализован в `AuthPage.tsx`
- Ответ на запрос субъекта: ≤5 раб. дней ✅ исправлено в PrivacyPage
- Предоставить данные субъекту: ≤15 дней (ст. 17 99-З)
- Cookie-баннер ✅ реализован
- Право на удаление аккаунта ✅ реализован в `/api/auth/account` (DELETE)
- Трансграничная передача (Meshy AI → USA): нужно явное согласие субъекта + уведомление о рисках (ст. 19 99-З)
- Email/push-рассылки: только с предварительным согласием (Закон о рекламе)

---

## 🔧 Рефакторинг кода — план (приоритеты)

### Tier 1 — СДЕЛАНО ✅
- `useRef<any>` → `useRef<ModelViewerElement>` в ARViewer.tsx
- `formatPrice()` вынесен в `src/lib/utils.ts` (убрана дублировка в 2 файлах)
- `emailToSlug()` вынесен в `src/lib/utils.ts`
- BottomNav: 130 строк inline SVG → lucide-react (Home, Heart, User, LayoutGrid, Plus, BarChart2)
- `@google/genai` удалён (не используется, -5-10 MB из bundle)
- `public/_headers` — Cloudflare CDN кэширование
- `scripts/nginx.conf` — production Nginx конфиг
- `railway.json` + `Dockerfile` — деплой конфиг

### Tier 2 — СЛЕДУЮЩИЙ ШАГ
```
server.ts (891 строк) → разбить на роуты:
├── routes/auth.ts      (login, register, me, logout)
├── routes/products.ts  (GET /products, GET /products/:id, POST)
├── routes/ar.ts        (POST /ar-view, GET /quota)
├── routes/referrals.ts (GET/POST /referrals)
├── routes/admin.ts     (admin endpoints)
└── server.ts           (только init: DB, middleware, router mount)
```

Определить `AuthRequest` интерфейс:
```ts
interface AuthRequest extends Request {
  user?: { id: number; email: string; role: string };
  sessionId?: string;
}
```
Заменить 21 вхождение `req: any` в server.ts.

### Tier 3 — ModelPage рефакторинг (564 строки)
```
ModelPage.tsx →
├── hooks/useArSession.ts    (AR state machine)
├── hooks/useAiDesigner.ts   (AI рекомендации)
├── components/ModelViewer/  
│   ├── ModelHeader.tsx      (навигация + кнопки)
│   ├── ModelSheet.tsx       (нижняя панель: цена, описание, отзывы)
│   └── ArPlacedBar.tsx      (оверлей "поставить")
└── ModelPage.tsx            (только state + routing)
```

---

## 🚀 Roadmap — Что строить дальше

### Sprint 1 (эта неделя) — Запуск MVP
1. Деплой на Railway (30 минут)
2. Подключить домен ardesign.by через Cloudflare
3. Наполнить реальными GLB-моделями (3-5 дверей через Meshy AI)
4. Cookie-баннер (для соответствия закону 99-З)

### Sprint 2 — Монетизация
1. BePaid интеграция (карты, ЕРИП)
2. Кассовое ПО (программная касса, СККО)
3. Юридические документы: заполнить `[УНП]`, `[ФИО]`, `[АДРЕС]`

### Sprint 3 — Рост
1. AI-ассистент подбора двери (Gemini API — код уже в GEMINI_API_KEY)
2. Meshy AI автопайплайн: фото → GLB за 30 сек (API готов в server.ts)
3. PWA push-уведомления (ServiceWorker уже есть)
4. Реферальная программа (routes/referrals.ts уже есть!)

### Sprint 4 — Масштаб
1. Cloudflare R2 для хранения GLB моделей (10 GB бесплатно)
2. Turso (edge SQLite) для масштабирования за пределы одного VPS
3. WebXR Depth API (iOS 17+ точное размещение на поверхности)
4. Маркетплейс: другие категории (мебель, светильники)

---

## 🏗️ Архитектура (текущее состояние)

```
Browser
  ↓ HTTPS (Cloudflare CDN)
Nginx (VPS / Railway)
  ├── /assets/*    → dist/ (immutable, CDN кэш 1 год)
  ├── /api/*       → Express :3000
  │    ├── JWT auth middleware
  │    ├── Rate limiters (express-rate-limit)
  │    ├── Helmet CSP
  │    └── SQLite (better-sqlite3, WAL mode)
  └── /*           → index.html (SPA fallback)

Frontend (React 19 + Vite)
  ├── @google/model-viewer → WebAR (WebXR + SceneViewer + QuickLook)
  ├── react-router-dom v7
  ├── tailwind 4 (CSS-first, no config file)
  └── lucide-react (иконки)
```

---

## 💡 Будущие технологии (думаем на шаг вперёд)

| Технология | Приоритет | Когда | Зачем |
|-----------|-----------|-------|-------|
| Cloudflare R2 | 🔴 HIGH | Сейчас | 10 GB GLB хранилища бесплатно, CDN в 300+ PoP |
| WebXR Depth API | 🔴 HIGH | iOS 17.4+ | Точное AR — дверь "встаёт" в проём по размеру |
| WebGPU | 🟡 MED | Chrome 121+ / уже | 60fps GLB рендеринг на среднем телефоне |
| Turso (libSQL) | 🟡 MED | 10k+ users | Edge SQLite, <10ms latency везде |
| AI Size Detection | 🟡 MED | Sprint 3 | GPT-4o Vision — автоизмерение дверного проёма |
| Cloudflare Workers | 🟢 LOW | 100k+ MAU | Убрать VPS полностью |
| WebXR Hand Tracking | 🟢 LOW | Meta / 2026 | AR без кнопок — жестами |

## 🔬 Оценённые сторонние инструменты (2026-04)

### ВЗЯТЬ
| Инструмент | Статус | Применение |
|-----------|--------|-----------|
| **EarlyBird** (americanexpress) | ✅ В CI | Secret scanner — PII, weak crypto, exposed keys в коде |
| **Zod** | ✅ Установлен | Валидация auth routes; всегда 422 с понятным сообщением |
| **@gltf-transform** + meshoptimizer | ✅ Установлен | GLB компрессия 31.6→1.6 MB (−94.8%) |
| **Playwright** (@playwright/test) | ✅ Установлен | 4 E2E spec файла + CI job + Mobile Safari проект |
| **modly** (lightningpixel) | 🗓 Q3 2026 | Локальная GPU-генерация GLB из фото (Hunyuan3D + TripoSG). Node.js frontend + Python backend, MIT. Берём только когда Meshy AI цена вырастет или появится on-premise требование от клиентов |
| **Pentest-Swarm-AI** (Armur-Ai) | 🗓 Перед prod | Swarm из Claude-агентов: recon (subfinder+nuclei+nmap) → classifier (CVSS) → exploit → report (SARIF). Go 1.24 + PostgreSQL+pgvector. Запускаем как GitHub Action (`deploy/github-action/action.yml`) за 1 неделю до prod — outputs SARIF в GitHub Security tab |

### НЕ БРАТЬ
| Инструмент | Причина |
|-----------|--------|
| **safeclaw** (princezuda) | Python personal assistant, не Node.js |
| **MiroFish** (666ghj) | Python+Qwen+Zep, ~40 LLM-вызовов/прогон, R&D Q4 |
| **Maestro** (RunMaestro) | Dev orchestrator, <3 человека в команде |
| **modddif.com** | Инструмент для 3D-артистов, Meshy покрывает наш пайплайн |
| **memlord** (glommer/MyrikLD) | MCP-сервер + Postgres+pgvector для LLM-памяти агентов. **У нас нет LLM-агентов в runtime** — only Gemini API для одноразового подбора. Переоценить когда появится продуктовый AI-чат |

---

## 🔐 Безопасность (текущий статус)

| Проверка | Статус |
|---------|--------|
| JWT HS256 pinned (не HS* wildcard) | ✅ |
| bcrypt cost 12 | ✅ |
| Prepared statements (0 SQL injection) | ✅ |
| Rate limiting: login 5/15min, AR 5/hr | ✅ |
| Helmet CSP + wasm-unsafe-eval | ✅ |
| `npm audit` → 0 vulnerabilities | ✅ |
| Zod validation на auth endpoints | ✅ |
| EarlyBird secret scan в CI | ✅ |
| HTTPS (certbot / Cloudflare) | Нужно на prod |
| CORS origin pinning (ALLOWED_ORIGINS env) | Настроить в prod |
| Pentest-Swarm-AI аудит | До prod-запуска |
| Input validation (zod schemas) | Рекомендуется |

---

## 📐 Дизайн-система (ARGentum)

| Токен | Значение |
|-------|---------|
| Primary | `#0a84ff` (iOS-синий, AR accent) |
| Background | `#0a0a12` (глубокий тёмный) |
| Surface | `#ffffff` / `#f5f5f7` (Apple light) |
| Text | `#1d1d1f` (не чёрный — Apple charcoal) |
| Silver | `#8e9ab0` (ARGentum silver) |
| Radius | 8px кнопки / 16px карточки / 24px модальные |
| Shadow | 3-слойная (0px/2px/4px) как Airbnb |
| Font | System-UI (SF Pro на iOS, Roboto на Android) |
| Logo | Вертикальный (icon над wordmark), AR(300)+design(600) |

---

*Этот файл — живой документ. Обновлять после каждого спринта.*
