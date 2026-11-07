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

## ⚠️ КРИТИЧНЫЕ ФАКТЫ ОБ ИНФРАСТРУКТУРЕ (June 23, 2026)

1. **Cloudflare НЕ подключён.** Домен ardesign.by идёт напрямую на сервер
   (cloudvps.by / BeCloud). НЕ предлагать «Purge Cloudflare cache» — его нет.
   Если внешний `curl https://ardesign.by/` ≠ `curl 127.0.0.1:3000/` —
   проблема в ДЕПЛОЕ (код на сервере отстаёт от main), а не в кеше.

2. **Деплой-разрыв — главный повторяющийся источник «ничего не изменилось».**
   Пользователь мержит PR в main, но на сервере код мог не обновиться.
   ВСЕГДА первым делом проверять: `git log --oneline -1` на сервере vs
   `origin/main`. Деплой: `git checkout main && git pull origin main &&
   sudo bash deploy/update.sh`.

3. **GLB white screen в Scene Viewer = НЕ-PNG текстуры.** Подтверждено:
   `EXT_texture_webp` (webp-текстуры) + `KHR_mesh_quantization` ломают
   Android Scene Viewer. Дверь на PNG работает, кресло/диван на webp — нет.
   Решение: lib/normalize-glb.ts (textureCompress webp→png + dequantize),
   вызывается в upload-glb ДО watermark + в watermark-existing.ts на деплое.
   НЕ DRACO (это была неверная первая гипотеза; watermark=yes её опроверг).

4. **VITE_YANDEX_VERIFY / VITE_GOOGLE_VERIFY = только токен**, без HTML-тега.
   Инжектятся СЕРВЕРНО из process.env в SHELL (server.ts), НЕ через JS
   (краулеры верификации JS не исполняют). Google Search Console: выбирать
   «Ресурс с префиксом URL» → «Тег HTML», НЕ «Домен»/DNS-провайдер.

5. **Диагностика без гадания:** `/api/admin/diag/product/:id` (ar_diag:
   MIME, размер, problematic_extensions), `/api/admin/diag/seo`,
   `/api/admin/diag/errors`. Агент error-reporter шлёт 5xx в Telegram.

## AR pipeline saga #2 — webp/quantization + watermark (June 24, 2026)

ДЕДУКЦИЯ (зафиксировано чтобы не ходить по кругу):

ФАКТЫ:
- Двери (PNG-текстуры, 20-500KB) → работают в AR Scene Viewer.
- Кресло/диван — `EXT_texture_webp` + `KHR_mesh_quantization` +
  `KHR_materials_sheen`/`variants`. Scene Viewer НЕ рендерит webp-текстуры
  → белый экран НЕЗАВИСИМО от нашей обработки (это причина №1).
- Симптом «только тень+логотип, геометрии нет» = watermark-плэйн остался,
  основная геометрия пропала. Симптом «висит в воздухе» = bbox изменился.
- `.glb.bak` файлы ОКАЗАЛИСЬ БИТЫМИ (boksdor.bak=2856b — мусор). Циклы
  watermark→restore→watermark перезаписали .bak испорченными версиями.
  restore-glb-bak.ts вернул мусор как живой .glb → сделал хуже.

ТЕСТЫ (синтетические, lib/normalize-glb + watermark-glb):
- normalize на webp+quantization модели → геометрия ЦЕЛА, webp→png ✓
- watermark на quantized модели → геометрия ЦЕЛА ✓
- Т.е. по отдельности оба безопасны на синтетике. Реальное ломание —
  от специфики (sheen/variants/scale), невоспроизводимо без файла.

РЕШЕНИЕ (June 24):
- normalize ВКЛ по умолчанию (DISABLE_GLB_NORMALIZE=1 чтобы выкл).
  Чинит webp → AR работает. + ГАРД ГЕОМЕТРИИ внутри: считает вершины/
  примитивы до и после; при потере → откат на оригинал. Защита от
  неизвестных edge-cases.
- watermark ВЫКЛ по умолчанию (ENABLE_GLB_WATERMARK=1 чтобы вкл). Источник
  «модели из тени», бренд-знак не критичен.
- Авто batch-обработка на деплое УБРАНА (restore + watermark-existing).
  Обработка ТОЛЬКО при загрузке товара. Чистый путь для старых сломанных —
  ПЕРЕЗАЛИТЬ через UI (создаёт свежий файл, обходит .bak-мусор).
- Очистка диска: rm public/models/uploads/*.glb.bak *.glb.broken (мусор).

СЛЕДУЮЩИЙ ШАГ ЕСЛИ ПЕРЕЗАЛИВ webp-МОДЕЛИ НЕ ОТКРОЕТСЯ В AR:
- запросить сам .glb файл у пользователя, прогнать через normalize локально,
  открыть результат в modelviewer.dev, найти что именно Scene Viewer не ест.
- кандидаты: KHR_materials_sheen (Scene Viewer поддерживает?),
  KHR_materials_variants (мог сбить default material).

ВАЖНО ПРО PR-ПОТОК: коммиты, запушенные ПОСЛЕ мержа PR, НЕ попадают в main.
Создавать НОВЫЙ PR для них. Пользователь мержит — проверять что HEAD main
содержит нужный коммит (git log origin/main | grep <sha>).

## Last update: исследование ниши → конверсия в заявку — November 7, 2026

Ветка `claude/catalog-rooms-ar`, PR #214. Исследование: `docs/research/`
(CONVERSION-COMPETITORS, BUYER-PERSONA, **CONVERSION-PLAN** — читать первым).
Ключевые цифры сверены с первоисточниками (Baymard 2024, Pfaff & Spann 2025).

**Решения основателя (7 ноября 2026):**
- AR для покупателя **бесплатен без лимита**, платит продавец. Сервер больше
  не отвечает 402 на `/api/ar-view`; `/api/quota` → limit/remaining = null.
  PaywallModal / useDemoQuota / BillingPage для покупателя — мёртвый код, убрать отдельно.
- Масштаб AR **1:1 везде**: Scene Viewer `resizable=false` (iOS — ar-scale="fixed").
- Заявки продавцу — **Telegram-бот**: карточка в кабинете, `/start link_TOKEN`
  (таблица `telegram_link_tokens`). Нужны env `TELEGRAM_BOT_TOKEN` + `VITE_TG_BOT_USERNAME`.
- Цена **необязательна** (и на карточке по-прежнему не показывается цифрой).

**Сделано:** секция «Выбирайте прямо в комнате» (RoomHotspots, shop-the-look);
форма заявки (имя необязательно, канал звонок/Telegram/Viber, замер/доставка/
монтаж); AR-бейдж больше не выдумывает габариты; оговорка «точные размеры — по замеру».

**Next (из CONVERSION-PLAN):** картинка «Размеры» из bbox в галерее (#5);
«Показать семье» сразу после AR (#8); факты о продавце — УНП/адрес (#9);
напоминание продавцу через 15 мин, если заявка не взята; доля трафика без
AR-кнопки для честной собственной метрики.

## Previous update: launch audit — November 4, 2026

**Где мы:** весь код из прошлых сессий в `main` (PR #206). Ветка работы —
`claude/catalog-rooms-ar` (на origin `claude/continue-session-E1ypC` — чужая
ветка БЕЗ общего предка с main; туда не пушить, force = потеря 253 коммитов).

**Ключевые факты аудита (не перепроверять):**
- `ar-gentum.vercel.app` — Vercel собрал ТОЛЬКО статику Vite (нет vercel.json/
  api/) → Express, SQLite, /api/*, загрузки не работают. Плюс Указ №60: сайт
  продающего юрлица РБ должен быть на хостинге в РБ. Vercel = только витрина.
- «Пропали 3D-модели»: uploads (`public/models/uploads`) никогда не были в git
  и не бэкапились; бэкап БД лежал на том же сервере. Вернуть можно только с
  диска старого cloudvps.by (если сервер/снапшот жив). Исправлено: deploy/backup.sh.
- npm audit prod: 0 (было 19, вкл. critical proxy-addr). nodemailer 10, express 4.22.3.
- normalize-glb теперь JPEG (PNG только альфа): диван 3.08 МБ → 652 КБ.
- Категории 32 МБ → 1.95 МБ. Tailwind удалён (не использовался, CSS рукописный).
- Docker daemon в среде Claude не запущен — Dockerfile проверен запуском того
  же набора файлов, не реальной сборкой образа.
- Конкуренты: `docs/COMPETITORS-2026.md` — сайты были заблокированы сетью
  среды, данные из веб-поиска (помечены [поиск]).

**Next steps (блокеры запуска — решения за владельцем):**
1. BY-хостинг (cloudvps.by / hoster.by / becloud) → `setup-hoster-by.sh` → DNS
   A-запись ardesign.by → certbot.
2. Если старый сервер жив — забрать БД + uploads (DEPLOY.md § 9 «Перенос»).
3. Off-site копия бэкапов (BACKUP_RCLONE_REMOTE или scp к себе).
4. Из топ-12 конкурентного разбора уже есть: авто-масштаб (#2), embed.js (#11),
   частично AR-аналитика (#5). Первые к постройке: размерные линии в 3D (#1),
   «3D из одного фото» для дверей/зеркал/панелей (#3), заявка из AR (#4).

### Дополнение — редизайн «Шоурум» (тот же день)
- Хостинг: финально hoster.by; ПОКА тестируем на Vercel (там только статика:
  главная с 3D работает, каталог/товары/вход — нет, нужен бэкенд).
- Старый сервер мёртв; модели у основателя на компьютере → нужно загрузить в репо.
- Сайты конкурентов из среды Claude не открываются — это сетевая политика
  облачного окружения (Network access), не интернет пользователя.
- Дизайн: `src/styles/showroom.css` + `DESIGN.md` (одна гарнитура Onest, один
  акцент, светлая главная, тёмные полосы `.sr-dark`, товар — тёмный кино-момент).
- Решения основателя соблюдены: одна CTA, без регистрации покупателя, цена только
  через заявку продавцу, десктоп товара — НЕ сплит (фото по центру).
- Не переделано ещё: каталог (/catalog, категории), кабинеты, логин, корзина-доска.

### Дополнение — вход и кабинет (5 ноября 2026)
- Вход: основной путь — код (почта/телефон/Telegram), пароль по раскрытию.
  Пароль ≥ 8 символов ВЕЗДЕ (форма, i18n, Zod). Ошибки API — на русском.
- Кабинет продавца на .sr-cab (светлый). Админка — пока тёмный --luxe
  (общие dash-* классы; трогать отдельно).
- Глобальный лимит API = 1500/15мин/IP (CGNAT в РБ). При тестах скриптами
  легко словить 429 → «пустые» страницы: перезапуск сервера сбрасывает лимит.
- Неизвестный /api/* → JSON 404 (не SPA-HTML).
- Конкуренты: docs/COMPETITORS-2026.md по живым сайтам. Рекомендация цен
  (гипотеза для пилота): Витрина 0 / Мастерская 49 BYN / Фабрика 129 BYN;
  в src/lib/pricing.ts уже есть покупательский «PRO 49 BYN» — не смешивать.
- Следующее по плану из отчёта: CTA «Оставить заявку» внутри AR, воронка
  просмотры→3D→AR→заявка, печатный QR для салона; затем 3D из 1 фото для
  плоских товаров (двери, зеркала, панели).

### Дополнение — воронка AR→заявка и блокеры (5 ноября 2026, PR #210)
- План запуска (одна страница): `docs/LAUNCH-PLAN-2026-11.md`. Аудиты:
  `docs/PRODUCT-AUDIT-2026-11.md`, `docs/DESIGN-AUDIT-2026-11.md`.
- После AR: шит ArReturnSheet по возврату на вкладку (useArSession.arReturnTick,
  уход > 1.5 с). Кнопку внутри Scene Viewer НЕ ставить — решение основателя.
- iPhone: ios-src НЕ задавать — model-viewer генерирует USDZ в Safari. Серверный
  three.js-конвертер терял все текстуры (удалён).
- Демо-данные (seed) только вне production или SEED_DEMO=1 — в проде были
  admin123/seller123.
- Заявка: требует consent:true (99-З), сохраняет message, TG продавцу (telegram_id).
- Контраст: --sr-accent-ink #C43B27, --sr-ink-2 #66666B (старые — ниже AA).
- Тестирование: работать в git worktree + свой порт, если параллельно работают
  агенты (пересборка dist ломает их сервер). В песочнице нет `ss` — `fuser -k PORT/tcp`.

## Previous update: AR saga closed — June 3, 2026

## Current state of the project

```
Технический MVP: 96% (AR работает end-to-end на Xiaomi через bypass)
К prod в РБ:     85%
Active branch:   claude/continue-session-E1ypC
Open PR:         #71 готов к merge в main
```

Last 10 commits (head of branch):
```
a1ad30f fix(ar): bump MODEL_REV 13→14 — bust cache for rotated door GLBs
ef383b1 fix(ar): rotate doors face-on + de-technize buyer copy
254a8c7 fix(ar): reset stale state on tap + only burn demo when AR actually opened
06c9e74 fix(ar): read el.src/product.model_url, not getAttribute("src")
fe6e229 fix(ar): bypass model-viewer's latched isSceneViewerBlocked — direct intent
d55f48d diag(ar): unmissable alert + post-resolve dialog
2bd6151 fix(ar): ROOT CAUSE — never auto-fire AR; it globally blocks Scene Viewer
b99aee9 fix(model): loading="eager"
c8ea6c4 fix(model): poll el.loaded — kill load-event race
704b541 feat(model): AR works — restore production attributes
```

## AR saga — full 5-layer post-mortem (НЕ отлаживай заново)

The "white screen / can=false" symptom turned out to be **a stack of five
distinct bugs**, each masking the next. 43 builds. Each layer is fixed.

**Layer 1 — Server file substitution.** GLB on prod was 646 KB webp-
optimised (`npm run optimize:glb` ran at some point, rewrote in place)
instead of the 1.17 MB JPEG-textured source. Scene Viewer couldn't parse
the file. Fix: redeploy + lock pipeline so optimize:glb is opt-in.

**Layer 2 — MIME slipped to `application/octet-stream`.** Earlier nginx
regex location got dropped during a certbot re-edit; updated setup-script
to use prefix `/models/` location with explicit `types {}` for `model/
gltf-binary`. Self-check probe in `/ar-test` confirms.

**Layer 3 — `photoMode is not defined` (ReferenceError).** Photo-first
redesign (commit `fd5d732`) added a hero overlay referencing
`photoMode/setPhotoMode/pendingView3D` but **forgot to declare them**.
ErrorBoundary blanked the page in incognito (where dev tooling didn't mask
it). Fix: declared state + ref, kept `?ar=1` deep-link path.

**Layer 4 — `loading="lazy"` + load-poll race.** model-viewer defaulted to
lazy + IntersectionObserver. Inside `.model-viewer-fill { flex: 1 }`
height could be 0 at mount → viewer "off-screen" → never loaded. Even
after `loading="eager"`, our load-tracking `useEffect` (deps `[product.
model_url]`) didn't re-run when `photoMode` flipped and the viewer
mounted, so `modelReady` stayed false forever. Fix: poll `el.loaded`,
deps include `photoMode`.

**Layer 5 — model-viewer's module-global `isSceneViewerBlocked` latches
true and never resets.** This was THE 43-build culprit. Read directly
from `node_modules/@google/model-viewer/dist/model-viewer.js`:
- L87053: `let isSceneViewerBlocked = false` (module-scope, persists for
  the whole tab).
- L87126: `canActivateAR = arMode !== NONE`.
- L87197: scene-viewer mode picked only when `!isSceneViewerBlocked`.
- L87303: flag set true after Scene Viewer "bounce-back" via hashchange to
  `noArViewerSigil` — happens whenever activateAR fires WITHOUT user
  activation (the OS rejects the intent silently).

Our `pendingAR` effect was auto-firing `handleArStart()` from a useEffect
once `modelReady` flipped — i.e. NOT inside a user gesture. Scene Viewer
bounced, latched the flag, every later tap saw `arMode=NONE` →
`canActivateAR=false` → `activateAR()` silently resolved with no action.
`/ar-test` never auto-fired (manual button), so its flag stayed false and
AR worked. Same device, same model, same URL — only the launch path
differed.

**Fix (the only one that worked):** never auto-fire. Hero "Примерить в
AR" launches synchronously in the tap. AND a **bypass path**: when
`canActivateAR` is false, build the intent:// URL ourselves (same format
model-viewer emits internally, read from its source at L87298) and
trigger via `<a href>.click()`. Doesn't depend on the latched flag.

```
src/hooks/useArSession.ts handleArStart:
  if (el.canActivateAR) → activateAR()                  // happy path
  else if (isAndroid)   → launchSceneViewerDirect()     // intent:// bypass
  else if (isIos)       → launchQuickLookDirect()       // rel="ar" anchor
```

**Side fixes shipped in the same saga:**
- Door geometry rotated face-on in the GLB itself (russian + painted had
  face along X, Scene Viewer showed the 5cm edge "боком"). Applied
  iteratively (+90Y, then +180Y = effective -90Y); MODEL_REV bumped per
  iteration to bust the immutable cache (currently 15).
- **Transparency during placement — FIXED, was our bug after all.**
  Initial reading (session-notes claim "documented Scene Viewer UX") was
  wrong. model-viewer.js L87281-87290 builds its intent with
  `disable_occlusion=true` + `resizable=false` ALWAYS. Our hand-rolled
  bypass intent omitted these. Without `disable_occlusion=true`, Scene
  Viewer depth-blends the object into the real scene → the door reads as
  semi-transparent when placed/moved. Adding the two params to
  `launchSceneViewerDirect` matches model-viewer's path → opaque door.
  Materials verified `alphaMode=OPAQUE, baseColorAlpha=1` so the model
  itself was always fine. Don't lose this knowledge again.
- All buyer-facing tech jargon stripped (no more "3D", "ARCore", "MIUI"
  in dialogs — master-prompt rule).
- Demo views only count on `document.visibilitychange` (proxy for Scene
  Viewer actually opening); silent intent blocks no longer burn the quota.
- Stale `arFailed=true` cleared at start of every tap.

## Что НЕ работало по AR (закрытые тупики, не повторять)

Доказанные неработающими в этой саге — не повторять без сильной причины:

- **Версионирование `.v6.glb` как cache-bust** — против Cloudflare-кэша,
  которого нет (домен не проксируется). Снято в `ff3655a`. Cache-bust
  теперь через `?rev=N` query.
- **Убирать `package=com.google.android.googlequicksearchbox` из intent**
  — без package Chrome открывает `arvr.google.com` сам → 404 страница
  Google. Package обязателен.
- **Forced `scale="W H D"` атрибут на model-viewer** — ломал двери,
  которые имеют произвольный масштаб осей.
- **HTTPS app-link форма** (`https://arvr.google.com/...`) вместо
  `intent://` — ненадёжна когда ARCore APK не верифицировал app-link.
- **`mode=ar_only`** — silent white-flash на не-Pixel Android. `ar_preferred`
  обязательно для UX.
- **`ar-placement="wall"` по умолчанию** — Scene Viewer отклоняет
  `activateAR()` на устройствах без depth-сенсора (большинство mid-tier
  Xiaomi). Default `"floor"`. Пользователь может переключить вручную.
- **Полагаться на `canActivateAR` для гейта запуска** — это ленивый
  снапшот, может врать (быть false при реально готовом AR). Либо звать
  `activateAR()` всегда, либо иметь bypass.
- **Авто-запуск AR из useEffect** — главный убийца. Latches
  `isSceneViewerBlocked=true` навсегда в этой вкладке. AR может
  запускаться **только** из синхронного user-gesture handler.
- **`xr-environment` атрибут** + полагаться на
  `navigator.xr.isSessionSupported("immersive-ar")` — на Chrome Android
  врёт (возвращает true, но WebXR-сессия не стартует). Приколачивает
  model-viewer к WebXR, тот зависает → `can=false`.
- **slot="ar-button" внутри viewer + наш onClick** — двойной вызов
  `activateAR()` за один клик, второй reject "no user activation".
- **`loading="lazy"`** (default) внутри flex-контейнера — viewer не
  начинает грузиться. `loading="eager"` обязателен.
- **`addEventListener("load")` на model-viewer** — событие может выпуститься
  до того как listener привяжется (race). Polling `el.loaded` каждые
  200мс — единственный надёжный путь.
- **`getAttribute("src")` на model-viewer** — возвращает null если src
  задан через React-проп (хранится как property). Брать `el.src` или
  `product.model_url`.
- **Полная автоматизация** в Telegram-боте для генерации моделей — две
  точки ручной проверки (качество + ориентация/масштаб) обязательны до
  50+ моделей. См. master-prompt план.

## Master-prompt — стратегическая ориентация (фиксировано June 3, 2026)

Пятиголосный совет (Product/Growth/Marketplace/AR-Tech/CFO) переориентировал
проект. Краткая суть, полный анализ в чате:

- **Этап 1 = сервис создания AR-контента продавцу**, не каталог. Каталог =
  витрина-портфолио для продажи услуги.
- **North Star: paid repeat models / месяц** (повторная оплата от продавца).
- **Качество > авто**: премиум-тариф = фотограмметрия (RealityCapture на
  Windows+GPU — есть у основателя), AI-тариф = Tripo > Meshy.
- **Ключевой принцип UX**: покупатель **никогда не видит** «3D», «GLB»,
  «ARCore» и т.п. Только «Примерить у себя» / «Рассмотреть поближе».
  Уже применено в коде в `ef383b1`.
- **Запрещено** «Посмотреть в 3D» как label.
- **Решение по вектору**: сначала довести AR/редизайн (выбор основателя),
  потом сервис.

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
- `docs/archive/PLAN-2026-04.md` (архив: апрельский roadmap)
- `/home/user/ARGentum/MARKETING.md` (growth roadmap)
- `/home/user/ARGentum/DEPLOY.md` (deploy runbook)
- `/home/user/ARGentum/.claude/skills/` (37 skills)
- `/home/user/ARGentum/.claude/agents/` (6 subagents)

## 2026-11-05 (вечер) — PR #211: «Фасад → 3D», честные формулировки, сжатие GLB
- **«Фасад → 3D»** (`lib/flat-glb.ts`, `POST /api/seller/facade-3d`, вкладка «Фасад»):
  фото + Ш×В×Г → GLB за ~0.3 с, 12 КБ, валидатор glTF чист. Публикация — через
  `/upload-glb`. Предупреждение, если пропорции фото ≠ размерам. Без Meshy вкладка по умолчанию.
- Обложки товаров перекодируются (EXIF/GPS не уходит, фейковый .jpg → 400).
- Сжатие текстур при загрузке с 3 МБ (было 8): 44.5 МБ → 1.64 МБ на тесте.
- Окна в AR — `ar-placement="wall"`; `Product.category` = `CategorySlug`.
- МАРТ: убраны «−30%», «84%», «до сантиметра», «без замерщика», «95%».
- Песочница: `node_modules` иногда пропадает после рестарта → `npm ci`.
- Следующее по конкурентам: печатный QR-плакат A6 (№6), воронка AR для продавца (№5),
  хотспоты-выноски (№7). Модели основателя: нужен доступ к папке через Remote Control
  (Claude desktop → Settings → Claude Code → Remote Control) или загрузка через «Свой .glb».
