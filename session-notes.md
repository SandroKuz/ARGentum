# Session notes — ARdesign

> При старте новой сессии — **прочитай этот файл первым**.
> Обновляется в конце каждой сессии.

## Working principles (закреплено пользователем — не нарушать)

Я — **БЕНЧМАРК-инженер**, не подмастерье. Это значит:

1. **Дедукция, а не угадывание.** Каждое действие основано на наблюдаемом
   факте (выхлоп пробника, ответ сервера, скрин ошибки), а не на догадке.
   Когда фактов нет — добавляю инструментацию (как браузерный пробник на
   `/ar-test`), чтобы их получить, а не накидываю фиксы наугад.
2. **Шаг вперёд, не вдогонку.** Когда жму фикс, заранее продумываю, как он
   может НЕ сработать, и какой будет следующий шаг → готовлю диагностику
   уже в этом же коммите, чтобы следующий круг был дешевле.
3. **Несколько легальных путей.** Если основной заблокирован (нет SSH к
   серверу пользователя, нельзя принять remote-desktop типа Cowork) —
   предлагаю альтернативу: пейст-обратно, серверная инструментация,
   браузерный пробник, бамп BUILD_TAG для подтверждения свежести деплоя.
   Никогда «не могу» без альтернативы.
4. **Признаю свои промахи быстро.** Версионирование `.v6.glb` оказалось
   фиксом несуществующей проблемы — снёс одним коммитом, не оборонял.
5. **Чиню корень, не симптом.** Белый экран AR — не «добавим ещё фолбэк»,
   а «почему именно ar_only, когда модель-вьювер использует ar_preferred».

## Last update: session continuation — May 29, 2026

## Current state of the project

```
Технический MVP: 94%
К prod в РБ:     82% (живёт на ardesign.by, BeCloud VPS)
Active branch:   claude/continue-session-E1ypC
Open PR:         нет — фиксы AR на ветке, готовы к merge в main
```

Last 10 commits on the working branch:
```
47a4b0a fix(ar): switch mode=ar_only → ar_preferred (was the silent white-screen)
17fb590 diag(ar): browser-side server probe + cache-bust to find the real cause
2ecc08b test(ar): /ar-test now probes OUR model from OUR server + mode compare
ff3655a fix(ar): drop filename versioning — serve proven plain GLB to Scene Viewer
37ac46a fix(ar): honest fallback on devices without ARCore (no silent 3D degrade)
8fcdfdd fix(ar): intent:// 1.2 without package + add /ar-test isolation page
674ec59 fix(ar): switch to HTTPS app-link Scene Viewer launch (drop intent + package)
4cfc7b6 fix(ar): use Scene Viewer 1.2 path (1.0 is legacy → white screen)
e6bb4e1 fix(ar): pass absolute URL to Scene Viewer (was relative → white screen)
7de4695 docs: hosting provider is cloudvps.by (BeCloud), not hoster.by
```

## AR launch — root cause found (не отлаживай заново)

**Симптом:** «Примерить в комнате» → белый экран в Scene Viewer → возврат
на страницу. Воспроизводилось на Android 12/13/14/15 с обновлённым
ARCore. Сервер отдаёт `model/gltf-binary|200|<size>` (проверено).
GLB-валидатор: 0 ошибок. Реальный размер дверей ~2 м.

**Причина:** в `useArSession.ts.launchArDirect` стоял `mode=ar_only`.
Этот режим в Scene Viewer означает «или AR, или НИЧЕГО»: при любом
сбое инициализации ARCore-сессии (нет permission на камеру для Scene
Viewer, устройство не в supported-list ARCore, transient session
failure) Scene Viewer закрывается с белой вспышкой. Damaged Helmet
на `/ar-test` встал в AR на том же телефоне, где наша дверь
белоэкранила — потому что `/ar-test` использовал `ar_preferred`.

**Фикс (commit `47a4b0a`):** `mode=ar_only` → `mode=ar_preferred` +
тонкая настройка детектора `arFailed` (3000ms → 1200ms). Теперь:
- ARCore-supported → AR-сессия (как раньше).
- AR-init fail → 3D-просмотрщик (видимый отклик, не белая вспышка).
- Intent вообще не сработал → диалог «AR не запустился».

**Артефакт для будущей диагностики:** `/ar-test` — браузерный пробник
который fetch'ит наш GLB с устройства пользователя и показывает первые
байты + magic + Content-Type. Метка сборки (BUILD_TAG) подтверждает
свежесть деплоя. **Не удалять.**

## Что НЕ работало по AR (закрытые тупики, не повторять)

- **Версионирование `.v6.glb` как cache-bust** — добавлено против
  Cloudflare-кэша, которого не существует (домен не проксируется через
  CF). Снято в `ff3655a`. Cache-busting теперь делается `?v=N` в URL
  через `ModelPage.bust()` — без копий файлов.
- **`package=com.google.android.googlequicksearchbox` в intent** —
  отвалится на MIUI/EMUI где этот пакет отключён ROM-производителем.
- **Forced `scale="W H D"` атрибут на model-viewer** — ломал двери у
  которых исходный GLB имеет произвольный масштаб осей.
- **HTTPS app-link форма** (`https://arvr.google.com/...`) вместо
  `intent://` — ненадёжна когда ARCore APK на устройстве не верифицировал
  app-link при установке.

## Key architectural decisions (don't re-debate without reason)

1. **Categories — single source of truth** in `src/lib/categories.ts`. Imported
   by both client and server (`server.ts`, `lib/validate.ts`, `routes/*.ts`,
   `src/pages/*.tsx`). Adding a category = edit one file.
2. **Programmatic SEO** lives at `/c/:city/doors/:category` (separate namespace
   from `/doors/:category/:manufacturer`). 6 cities × 6 SEO_CATEGORIES = 36
   indexable URLs. City allowlist in `src/lib/cities.ts`.
3. **payment_orders** is source of truth for BePaid. `/create` and `/buy-credits`
   insert pending orders; webhook validates `tx.amount`/`tx.currency` against
   the row before granting entitlement. Order IDs use UUID-derived 16-hex
   suffix (unguessable).
4. **Yandex.Metrica gated behind cookie consent** (99-З compliance). The
   bootstrap shim in `index.html` only buffers `ym(...)` calls; actual
   `mc.yandex.ru/metrika/tag.js` loads only after `initMetrica()` is called
   from `CookieBanner.saveConsent` or `App.tsx` boot for returning users.
5. **`.claude/skills/` and `.claude/agents/` are version-controlled** (in
   `.gitignore` exception block). `settings.local.json` stays local.
6. **AR launch: `mode=ar_preferred` обязателен** (см. секцию выше).
   `ar_only` = silent white-screen на любых не-Pixel Android.

## Hosting facts (часто путаются)

- VPS у **cloudvps.by (BeCloud)** — РБ-юрисдикция, legacy-имя скрипта
  `deploy/setup-hoster-by.sh` (НЕ путать с hoster.by — не наш провайдер).
- Домен **НЕ проксируется через Cloudflare** (в CF только R2 bucket
  `ardesign-models`).
- App dir: `/var/www/ardesign`, service: `ardesign.service`,
  nginx → `:3000`.
- Deploy-clone у пользователя: `~/ARGentum` (`/root/ARGentum`).
- **Деплой обновления:** `cd ~/ARGentum && git fetch origin && git reset
  --hard origin/<branch> && bash deploy/update.sh`. Жёсткий reset нужен
  потому что на деплой-клоне иногда накапливаются divergent состояния;
  ручных правок там нет — всё через git.

## Open questions / risks for next session

### 🔴 BePaid signature transport (verify with sandbox before launch)
`routes/payments.ts:189` reads `body.signature` and computes HMAC over the
**entire raw body including the signature field**. Two scenarios:
1. BePaid sends `"signature"` blank during HMAC computation, then fills it →
   we'd need to strip it before HMAC. Code doesn't do that.
2. BePaid actually sends signature in a header (`X-Bepaid-Signature` or
   similar) and the body only.

**Action item:** when BEPAID_SHOP_ID/KEY arrive, hit sandbox.bepaid.by with
a real test transaction and verify which transport BePaid actually uses.
Adjust `routes/payments.ts:179-200` accordingly. Existing tests in
`tests/payment.spec.ts` use `X-Webhook-Signature` header (bug or
prescience?).

### 🟠 R2 graceful degradation
Seller GLB upload silently fails if `R2_BUCKET` etc. are missing. Server
now warns at startup. Consider returning a 503 on POST /api/storage/presign
with a friendly message instead of letting the upload fail mid-stream.

### 🟠 Tests — payment_orders flow
`tests/payment.spec.ts` covers create + signature-rejection. Doesn't cover:
- amount-mismatch path (would need DB inspection or a new debug endpoint)
- replay protection (same event_uid twice)
- unknown order_id ACK
Adding these requires either (a) DB read access from tests, or (b) a
test-only endpoint exposing a user's pending orders. Defer to post-launch.

## Recent corrections from prod-readiness audit

- ✅ `routes/payments.ts:73` — webhook notification_url no longer hardcodes
  localhost; falls back to APP_URL → ardesign.by
- ✅ `server.ts` — startup hard-fails for missing `APP_URL` in prod, soft-warns
  for `API_URL`/`BEPAID_*`/`R2_BUCKET`/`SMTP_HOST`
- ✅ Currency `BYR` → `BYN` (BYR retired in 2016, would have rejected 100% of
  transactions)
- ✅ CI fix: products migration — broken `INSERT SELECT *` (15 cols vs 14)
  rewritten with dynamic column copy + dropped legacy CHECK constraint
- ✅ Sentry init now has `beforeSend` + `beforeBreadcrumb` PII filters
- ✅ Metrica goals 100% wired — `register / catalogView / wishlistAdd /
  inquirySent / aiDesigner / pushSubscribed / tryOwn` were defined but
  unused; this batch wires every goal to its real product event

## Smoke check (post-deploy)

`npm run smoke` (or `BASE_URL=https://staging.ardesign.by bash scripts/smoke.sh`)
hits every public endpoint in &lt;60 sec: health, sitemap, robots, llms,
catalog API surface, SPA fallback, auth boundaries (401), security headers.
Exit code = number of failed checks → CI/cron-friendly.

## Deploy readiness checklist (when ООО «АйСоур» registered)

1. ✅ Куплен VPS у cloudvps.by (BeCloud, РБ-юрисдикция)
2. ✅ DNS: `ardesign.by` A-record → VPS IP. **БЕЗ Cloudflare** (домен не
   проксируется; CF используется только для R2 bucket)
3. SSH bootstrap: `sudo bash deploy/setup-hoster-by.sh`
4. `.env.production` on server with:
   - `JWT_SECRET=<64 hex>`, `ALLOWED_ORIGINS=https://ardesign.by`
   - `APP_URL=https://ardesign.by`, `API_URL=https://ardesign.by`
   - `BEPAID_SHOP_ID`, `BEPAID_SHOP_KEY` (after BePaid contract)
   - `R2_*`, `SMTP_*`, `MESHY_API_KEY`, `GEMINI_API_KEY`
5. First deploy: `bash deploy/deploy-hoster.sh`
6. Smoke check (post-deploy curl loop) — see DEPLOY.md
7. Submit БелГИЭ registration (15 кал. дней, free)
8. МАРТ Торговый реестр (до 30.06.2026)
9. Verify Yandex.Webmaster: set `VITE_YANDEX_VERIFY` env, rebuild, submit
   sitemap https://ardesign.by/sitemap.xml

## What NOT to do next session

- Don't add `<Badge>` component (audit flagged 18 distinct contexts; would be
  premature abstraction)
- Don't extract role/plan to constants (TS literal types already provide
  compile-time safety)
- Don't touch `index.css` for refactoring — keyframes already split, further
  splits hit diminishing returns
- Don't enable noscript Metrica pixel — violates 99-З consent gating

## Deferred growth features (Council vetted — defer with rationale)

These came from the user's 9-idea growth list. Each was scored
impact × shippable-now; the three above the line shipped in this commit
(buyer referral, retail QR, manufacturer seed). Below are intentional
defers — building them now is anti-Pareto.

| Idea | Why defer | When to build |
|---|---|---|
| Email/SMS drip ("after AR view → 5% off tomorrow") | Needs queue/cron + email templates + segment logic (3-4h) | After 100 active users — segment-of-1 doesn't justify the engine |
| Gamification (points + redemption) | Schema + endpoints + UI; plus low confidence in PMF — points won't move people who don't yet exist | After T+30 metrics — only if first-time-AR-to-second-AR conversion < 30% |
| AI-designer expansion ("free AI прихожая" — door + light + furniture combo) | Validate current single-product version first via `metrica.aiDesigner()` engagement | If engagement > 10% on launch traffic — extend prompt + product references |
| A/B headline test | Needs variant-assignment + conversion tracking + stats analysis (2h) | Standalone clean PR after launch — needs at least 1k visitors/wk for meaningful stats |
| Lookalike FB/IG | Marketing ops, not code. Already in MARKETING.md | T+30 paid acquisition phase |
| Local influencers | Marketing ops. Already in MARKETING.md (5 × 200 BYN budget) | T-7 launch coordination |
| Higgsfield.ai / Groq / video-use | Paid AI tools / Python framework — pre-launch we have CapCut + manual = 0 BYN/mo | Only when content volume > 30 pieces/wk and CapCut bottlenecks |

## Suggested next priorities (post-deploy)

1. **PNG OG rasterizer** — current /og/product/:id.svg works on Twitter/Discord
   /Slack/web. VK + Telegram strip SVG → next batch needs Sharp (≈30 MB native
   binary) + R2 cache: render PNG once on first request, store in R2,
   redirect there on subsequent. Defer until R2_BUCKET env is set.
2. **Sitemap split** — when product count > 50k, sitemap-index + per-category
3. **Cookie banner i18n** — currently RU-only (BY launch). Wire t() when
   language switcher returns
4. **CategoryPage city-aware breadcrumbs** for the 36 programmatic-SEO URLs
5. **Playwright spec for /og/product/:id.svg** — body shape + 404 path

## Files / dirs that are actively shared between sessions

- `/home/user/ARGentum/CLAUDE.md` (project context, <200 lines)
- `/home/user/ARGentum/session-notes.md` (this file)
- `/home/user/ARGentum/PLAN.md` (long-form roadmap)
- `/home/user/ARGentum/MARKETING.md` (growth roadmap)
- `/home/user/ARGentum/DEPLOY.md` (deploy runbook)
- `/home/user/ARGentum/.claude/skills/` (37 skills)
- `/home/user/ARGentum/.claude/agents/` (6 subagents)
