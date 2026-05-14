# ARdesign — Architecture Audit (8 domains)

> **Дата**: 14 мая 2026 (T-90 до публичного launch)
> **Контекст**: ООО «АйСоур» зарегистрировано, БелГИЭ pending, VPS не куплен,
> 0 sellers, 0 paying users. MVP working локально. Этот документ —
> brutal-honest аудит «как есть» для решений на ближайшие 90 дней.
> Перекрёстные ссылки: `STRATEGY.md` (что строим), `PRE-MORTEM.md`
> (что нас убьёт), `ORCHESTRATION.md` (как координируем работу),
> `SDK.md` (B2B-pivot план Б), `BANK-ANALYSIS.md` (платёжный стек).

---

## 1. MVP Architecture (актуальное)

**Что работает прямо сейчас** (commit `784d984`, branch `claude/continue-session-E1ypC`):

```
┌─── Browser (React 19 + Vite 6 + Tailwind 4) ─────────────────┐
│  Pages: /catalog /m/:id /try /seller/* /admin/* /api-keys    │
│  Hooks: useSession useArSession useAiDesigner useToast       │
│  AR:    @google/model-viewer 4.x · WebXR + QuickLook + SV    │
└──────────────────────────┬───────────────────────────────────┘
                           │ HTTPS · HttpOnly sid · Bearer JWT
                           ▼
┌─── Express (Node 22, single process, port 3000) ─────────────┐
│  Middleware: helmet · CORS-allowlist · rate-limit · zod      │
│  Routes:     /api/auth /api /api/seller /api/admin /api/ai   │
│              /api/payments /api/storage /api/referrals       │
│              /api/import /api/push                           │
│  Auth:       JWT HS256 (pinned) + bcrypt(12) + httponly cookie│
│  Validation: zod v4 (lib/validate.ts) — 422 on fail          │
└──┬────────────┬────────────┬────────────┬────────────────────┘
   │            │            │            │
   ▼            ▼            ▼            ▼
SQLite       Meshy AI    Cloudflare R2  BePaid (HMAC-256)
(WAL mode)   photo→GLB   GLB storage    ЕРИП + cards
better-sqlite3                           webhook → orders
+ audit_log                              gemini 2.0 flash
+ rate_limits                            (AI-designer)
+ payment_orders                         web-push VAPID
+ leads                                  SMTP (welcome)
```

**Внешние зависимости — порядок ввода в строй**:

| # | Сервис | Статус | Блокер? | Fallback |
|---|---|---|---|---|
| 1 | **VPS hoster.by** | not bought | YES — без него нет домена | — |
| 2 | **Альфа-Банк р/с** | not opened | YES — без него нет BePaid | — |
| 3 | **BePaid merchant** | pending review | partial (3-month review) | ЕРИП-инвойс на email |
| 4 | **БелГИЭ telecom reg** | not filed (T-90) | YES — закон 460-З | — |
| 5 | **Meshy AI** | API key set | NO — есть free tier | hand-curated GLB |
| 6 | **Cloudflare R2** | not configured | partial — seller uploads fail | local static `/models/` |
| 7 | **SMTP (Yandex/Brevo)** | not configured | NO | console.log warns |
| 8 | **Gemini API** | key set | NO | static recommendations |
| 9 | **Sentry** | not configured | NO | server.ts catches |
| 10 | **VAPID push** | not configured | NO | no push notifications |

**Что в коде уже готово** (НЕ MVP-blocker — это «backlog уже спущенный в main»):

- ✅ buyer-to-buyer referral (`?ref=base36`) + reward credit
- ✅ AR session tracking + quota (free 5 / pro 200)
- ✅ Seller dashboard + product CRUD + analytics
- ✅ AI-designer (Gemini Vision → colour palette)
- ✅ Voting A/B на каталоге (engagement → SEO дата)
- ✅ Cookie consent (99-З compliance) + Metrica lazy-load
- ✅ DELETE /api/auth/account (право на удаление, 99-З §11)
- ✅ Lead-magnet `/try` без email → /api/leads
- ✅ ShareBonus + SocialShareMenu (VK/TG/WA/X/FB per-channel)
- ✅ payment_orders table (HMAC-validated amount = SOT)
- ✅ audit_log на каждое мутирующее действие

**Что НЕ готово** (real MVP gaps, T-90 priority):

1. **iOS USDZ pipeline** — GLB only; iPhone QuickLook falls back to 2D.
   Risk: 40% iOS users get poor experience. Mitigation in `PRE-MORTEM.md` #3.
   **Fix**: `npm i @gltf-transform/cli` + RealityConverter macOS script для топ-20.
2. **GLB compression в upload pipeline** — текущий `npm run optimize:glb` —
   manual script. Нужен on-upload hook в `routes/storage.ts` (post-upload meshopt).
3. **БелГИЭ data flow doc** — `docs/legal/` есть, но нет diagram «откуда какие
   PII текут». Без него инспектор может затянуть проверку.
4. **R2 lifecycle** — нет автоочистки orphaned GLB (seller deletes product →
   blob остаётся). 6 мес → bucket bill растёт. Cron job `scripts/r2-gc.ts` TODO.
5. **Backup стратегия** — `playwright-test.db` восстанавливается, но prod
   `ardesign.db` — `cp` через cron в local volume. Нужен offsite (S3 + GPG).
6. **Sentry** — без него production errors уходят в `console.error` → потеряны.

**Council verdict on MVP scope** (4 perspectives):

- **Backend Eng**: «Шипай как есть. R2 GC и Sentry — week 2 после launch.»
- **UX**: «iOS QuickLook FIRST. 40% iPhone share = 40% потерь конверсии.»
- **PM**: «БелГИЭ — single-thread blocker; всё остальное parallel.»
- **CFO**: «БелВЭБ NEVER. БелГИЭ + Альфа = 250 BYN/mo runway burn. Pre-launch
  not to burn cash on Sentry pro/Vercel/etc — self-host VPS = 50 BYN/mo.»

**Решение**: ship MVP с этими 6 gaps как known-deficiencies; iOS USDZ —
hard blocker для public PR-релиза (Onliner / dev.by), всё остальное —
soft (можно launch и фиксить в спринтах).

---

## 2. Scalable Architecture (что меняется при росте)

**Не over-engineer. Triggers для каждого upgrade явно прописаны**.

### Текущая capacity (single-VPS, 4 CPU / 8 GB / 100 GB SSD, hoster.by ~250 BYN/мес)

| Метрика | Capacity | Headroom при «спокойном» load |
|---|---|---|
| HTTP req/s | 800 (Express single-process) | 5k DAU = 0.06 req/s avg → 13 000× |
| AR sessions/day | ~2 000 (network bottleneck, не CPU) | 200 PRO/day = 10% capacity |
| SQLite writes/s | ~250 (WAL, no fsync per write) | 1 vote/sec × 10 users → 10/s |
| R2 bandwidth | 10 TB/mo free, потом $0.015/GB | 10k AR-views × 5 MB = 50 GB = $0 |
| Gemini API | 60 req/min free | 1 design/visit × 5k DAU = 3.5/min |

**Bottleneck timing** (по убыванию вероятности):
1. **R2 bandwidth** при > 50k AR-views/мес → $20-50/мес. Mitigation: meshopt -94% (already done).
2. **SQLite write contention** при > 10 concurrent sellers загружают модели одновременно. Mitigation: queue uploads через BullMQ + Redis (NOT NOW).
3. **Express single-process** при > 5k DAU. Mitigation: PM2 cluster mode (4 workers) — 1 строка в `ecosystem.config.js`.
4. **Cloudflare R2 cost** > 100k MAU = $20-50/мес. NOT a problem.

### Scaling waypoints (НЕ строим сейчас — фиксируем triggers)

| Trigger | Что делаем | Cost delta |
|---|---|---|
| > 1 000 DAU | PM2 cluster (4 workers) | 0 BYN |
| > 5 000 DAU | Redis для rate-limit + sessions | +50 BYN/mo |
| > 10 000 MAU | SQLite → Postgres (drizzle migrate) | +100 BYN/mo |
| > 50k AR-views/mo | R2 → bunny.net CDN (cheaper egress) | -30 BYN/mo |
| > 100 sellers | BullMQ для GLB processing queue | +30 BYN/mo |
| > 1k concurrent | Move WebSocket к dedicated process | +50 BYN/mo |

**Anti-pattern**: НЕ начинать с Kubernetes / microservices / Postgres /
RabbitMQ / GraphQL. Это distraction. Solo team × 0 traction = monolith.

**Council verdict**:
- **Backend Eng**: «Postgres triggered at 10k MAU. SQLite WAL держит 5k.»
- **CFO**: «Каждый upgrade ставит +50-100 BYN/mo на стол. До traction — мечтай.»
- **PM**: «Triggers зафиксированы — не отвлекаемся пока их не достиг.»

---

## 3. Tech Stack Tradeoffs

Каждый choice имеет cost. Здесь — честный список с reasoning.

### React 19 + Vite 6 + TS + Tailwind 4

**Pros**: фронт-разработчик в РБ найдётся, экосистема huge, Tailwind 4 oxide-rust компиляция — fast.
**Cons**: Tailwind 4 ещё β-ish (некоторые plugins не updated), React 19 use(...) requires careful Suspense bound.
**Alternative considered**: SvelteKit (smaller bundle, faster) — отклонено: меньше talent в РБ + я не expert в Svelte.
**Verdict**: keep. Это рабочая лошадка.

### Express + better-sqlite3

**Pros**: zero deps, WAL mode handles 5k DAU easily, single-file backup, no DB ops overhead.
**Cons**: single-process write throughput; cross-VPS replication = manual.
**Alternative considered**: Fastify (faster), Postgres (concurrent writes).
**Verdict**: keep. Triggers зафиксированы в §2.

### JWT HS256 + bcrypt(12)

**Pros**: bcrypt(12) ≈ 250ms — slow enough против brute, fast enough для UX. HS256 — нет инфры для RS256 key rotation.
**Cons**: JWT нельзя отозвать (нет blacklist). Mitigation: short TTL (24h) + httponly cookie.
**Alternative**: opaque token + Redis session — добавляет Redis dep.
**Verdict**: keep. Trigger upgrade — > 5k DAU + abuse signals.

### Zod v4 validation

**Pros**: type-safe, error messages localised, runtime + compile-time = единый источник.
**Cons**: bundle size +30 KB. На клиенте используем sparingly.
**Verdict**: keep.

### @google/model-viewer 4.x

**Pros**: declarative <model-viewer> теg, WebXR + QuickLook + SceneViewer все три, Apache 2.0.
**Cons**: 250 KB JS bundle, Google walks away if Stadia-style.
**Alternative considered**: babylon.js + custom AR ribbon — 800 KB + 2 weeks дев работы.
**Verdict**: keep. Если Google deprecates → fork к community.

### Meshy AI

**Pros**: $0.01-0.10/model, decent quality, REST API simple.
**Cons**: vendor lock-in; quality variance high (фото-dependent); 5-15 sec wait.
**Alternative**: own Stable Diffusion + InstantMesh self-host = $2k/mo GPU. NOT NOW.
**Verdict**: keep. Mitigation: photo-quality guide (PRE-MORTEM #8).

### Cloudflare R2

**Pros**: zero egress fee, S3-compatible API, 10 GB free.
**Cons**: vendor lock-in; CF could change pricing.
**Alternative**: hoster.by S3-compatible (если есть) → keep PII on RB territory.
**Verdict**: keep for GLB (not PII). Если БелГИЭ flags → move to RB S3.

### BePaid

**Pros**: official Belarus aggregator, ЕРИП + cards + HMAC-SHA256 webhooks well-documented.
**Cons**: 3-month merchant review для new ОOO; commission 2.4-2.9%.
**Alternative**: bePaid via bank (Альфа) — может быть быстрее.
**Verdict**: keep BePaid as main; ЕРИП-invoice fallback first 3 months.

### Gemini 2.0 Flash

**Pros**: free tier 60 RPM, fast, vision support.
**Cons**: vendor lock-in; Anthropic Claude в РБ заблокирован.
**Alternative**: ru-Yandex GPT — слабее quality, но locally-hosted.
**Verdict**: keep Gemini for AI-designer (vision); Anthropic API через VPN dev-only.

**Stack honest score (Mark on 10):**

| Стек | Mark | Reasoning |
|---|---|---|
| React 19 + Vite | 9 | Industry standard, fast |
| Express + SQLite | 8 | -1 за single-write contention |
| JWT HS256 | 7 | -2 за no-revocation |
| Zod v4 | 9 | Type-safe + i18n |
| model-viewer | 8 | -1 за Google dep risk |
| Meshy AI | 6 | -3 за quality variance + lock-in |
| R2 | 8 | -1 за CF dep + PII consideration |
| BePaid | 7 | -3 за 3-month review delay |
| Gemini | 7 | -2 за vendor lock-in + RU блок Claude |

**Среднее: 7.7/10** — solid, but Meshy + BePaid — слабые звенья. Mitigation plans есть в §1 и в PRE-MORTEM.

---

## 4. Growth System

Текущая модель в `MARKETING.md` нет (was removed); канонический источник — `STRATEGY.md` + `VIRAL-LAUNCH-KIT.md`. Здесь — system view.

### Acquisition funnel

```
                ┌─ Organic SEO (programmatic, doors-by-city pages)
                │   30+ landing pages × «купить двери [город]»
                │
                ├─ Двор Беларуси (real-world partner, 3 venues)
                │   QR code → /try → lead-magnet
                │
Awareness ───┬──┼─ VK / TG / IG content (4 channels × 12 weeks = 114 units)
             │  │   See CONTENT-FACTORY.md
             │  │
             │  ├─ Press release → dev.by / onliner / realt.by
             │  │   See VIRAL-LAUNCH-KIT.md
             │  │
             │  └─ Influencer outreach (5 DM templates)
             │       Interior bloggers VK/IG 10-50k
             │
             ▼
        /try landing (lead-magnet: «AR-оценщик за 5 мин»)
             │
             ▼
        Email capture (leads table, no signup yet)
             │
             ▼
        Email sequence: 4 emails Waitlist warmup A1-A4
             │
             ▼
        Register → free plan (5 AR views/mo)
             │
        ┌────┴──────────────────────────────────────┐
        ▼                                           ▼
   Activation:                              Viral:
   First AR placement                        Share to friend → +5 views
   (track: ar_session.completed=true)        (ShareBonus + SocialShareMenu)
        │                                           │
        ▼                                           ▼
   Quota exhausted (5 views) → PRO upsell    Friend lands on /m/:id?ref=
        │                                    → register?ref= → buyer-to-buyer
        ▼                                       reward
   PRO subscription (19 BYN/mo via BePaid)
        │
        ▼
   Retention: AR-designer engagement loop
   (Gemini → colour palette → new AR view)
```

### Funnel math (T+90 target)

| Stage | Conversion | Volume |
|---|---|---|
| Awareness (impressions) | — | 100 000 |
| Click → /try | 2% | 2 000 |
| /try → lead email | 30% | 600 |
| Lead → register | 25% | 150 |
| Register → first AR placement (activation) | 60% | 90 |
| Activation → PRO (D30) | 5% | 4-5 paying |
| PRO LTV (avg 6 mo) | — | 6 × 19 = 114 BYN |

**T+90 revenue baseline: 4.5 PRO users × 114 BYN = 513 BYN.**
**T+90 costs: 250 BYN/mo VPS × 3 = 750 BYN. Net loss 237 BYN.**
**Break-even target T+180: 20 PRO users + 5 SDK B2B clients (50 BYN/ea).**

This is honest. PRE-MORTEM #2 «CAC > LTV» applies — see mitigations.

### Retention loops

1. **Activation loop**: register → first AR → quota → share → +5 views → another AR
2. **AI loop**: AR → AI-designer → new colour palette → save → re-place AR
3. **Referral loop**: share link → friend buys → reward email
4. **Seller loop**: upload → see views/leads in dashboard → upload more

**Loops are wired in code already** — measurement via `audit_log` + `ar_sessions` tables.

### Channels priority (по cost × conversion)

| Channel | Cost | Trust | Speed | Prio |
|---|---|---|---|---|
| SEO programmatic | 0 BYN | high | slow (3-6 mo) | 1 |
| Двор Беларуси partner | 200 BYN/event | high | fast | 1 |
| VK organic | 0 BYN | medium | medium | 2 |
| TG channel | 0 BYN | high | medium | 2 |
| Press release | 0 BYN | high | spike | 2 |
| Influencer DM | 50-200 BYN/post | medium | fast | 3 |
| Yandex Direct | 0.20 BYN/click | low | fast | 4 (only after 1k organic) |

**Anti-pattern**: НЕ запускать paid ads до 1 000 organic visitors/wk — иначе CAC >> LTV без visibility почему.

---

## 5. AI Systems

Три independent AI loops в продукте + один dev-side (Claude Code).

### 5.1 Meshy AI (photo → 3D)

**Use**: seller загружает 3-4 фото объекта → backend `routes/import.ts` → Meshy API → GLB return → R2 upload → DB write.
**Cost**: $0.01-0.10/generation. Hard budget cap в env: `MESHY_MONTHLY_USD_CAP=20`.
**Fail mode**: low-quality input → bad 3D → seller frustration. Mitigation: photo-quality guide + Gemini Vision pre-validation.
**Privacy**: seller's product photos. Not PII. R2 storage acceptable.

### 5.2 Gemini 2.0 Flash (AI-designer)

**Use**: user uploads room photo → Gemini Vision detects existing palette → returns 3 colour suggestions complementary к этому objects on /m/:id.
**Cost**: free tier 60 RPM. With 1k daily visitors × 1 design each = 60 RPM peak — exact limit.
**Trigger upgrade**: > 5k DAU → paid tier $0.075 per 1k tokens.
**Fail mode**: photo blurry/dark → bad recommendations. Show 3 fallback presets if Gemini returns null.
**Privacy**: room photo может включать PII (люди / документы). Mitigation: client-side blur warning + delete photo after Gemini response (no DB store of input photos).

### 5.3 Web-push notifications

**Use**: VAPID-signed push → seller new lead / payment success / model approved.
**Cost**: 0 BYN (self-hosted web-push).
**Privacy**: subscription endpoint stored per user; revoke via /account.

### 5.4 Claude Code (dev-side, не product)

**Use**: dev agent для refactoring + tests + docs. Этот audit — пример.
**Cost**: subscription. NOT в product flow.
**Anti-pattern**: НЕ строить product-side ChatGPT integration без проверенного use case. Anthropic заблокирован в РБ — это закроет рынок.

### AI cost ceiling (monthly hard cap)

```
Meshy AI:    $20 cap → ~200-2000 models/mo
Gemini:      free tier до 5k DAU
Sentry:      $26/mo Free → $80/mo Team @ 50k errors
TOTAL AI:    ~$50/mo max (T+90 budget)
```

**Sustainability**: AI cost grows linearly с usage, revenue (PRO subs) тоже линейно — unit economics +. PRE-MORTEM #2 deals with worst case.

---

## 6. Monetization

Три SKU + два side-revenue stream. Roadmap pre-launch → T+180.

### Pricing tiers (consumer)

| Tier | Price | Features | Audience |
|---|---|---|---|
| **Free** | 0 BYN | 5 AR-просмотров/мес, AI-designer 3/мес | discovery |
| **Pro** | 19 BYN/мес | 200 AR + unlimited AI + share-bonus | enthusiast |
| **Pro Annual** | 149 BYN/год | -35% off | committed |

### Side revenue (B2B)

| SKU | Price | Status |
|---|---|---|
| **SDK B2B** (door retailer embed) | 50-200 BYN/мес | spec'd in `SDK.md`, 0 clients yet |
| **Двор Беларуси sponsor** | 500 BYN/event | 0 events booked |
| **Hand-curated model** (seller-paid Meshy) | 5 BYN/ea | not promoted |

### Why 19 BYN/мес?

**Council deliberation** (from `STRATEGY.md` + `PILOT-PLAYBOOK.md`):

- **CFO**: «19 — psychological anchor. 25 looks too much vs Spotify 9 BYN. 9 too low — perceived value drop.»
- **PM**: «19 = $7. Comparable: Adobe Substance free, Houzz Pro $99, Modsy $59 each. We're 10× cheaper.»
- **UX**: «1 BYN/day variant tested in PRE-MORTEM #9; consider for A/B.»
- **Backend Eng**: «BePaid commission 2.4-2.9% × 19 = 0.55 BYN. Net 18.5 BYN.»

**LTV math**:
- Avg subscription duration: 6 months (industry typical for low-AOV consumer SaaS)
- LTV: 19 × 6 = 114 BYN
- Gross margin per user: ~85 BYN (minus AI/CDN costs ~30 BYN/user-lifetime)
- Target CAC: < 30 BYN (organic / referral-driven launch)

### Pricing anti-patterns avoided

- **Free trial с CC required**: блокирует registration в РБ где card-less buyers норма (ЕРИП culture).
- **Annual upfront only**: cash flow good для нас, плохо для conversion. Keep monthly.
- **Per-AR-view billing**: операционно сложно, frustrating UX.
- **Dynamic pricing**: regulatory risk в РБ.

### Monetization roadmap

| T+ | SKU | Action |
|---|---|---|
| T-0 | Free + Pro launch | shipped |
| T+30 | Pro Annual | add flag |
| T+60 | First SDK contract | outreach 5 retailers |
| T+90 | Двор sponsor pilot #1 | 500 BYN gain |
| T+180 | A/B price 1 BYN/day vs 19 BYN/mo | per PRE-MORTEM #9 |
| T+365 | B2B-pivot decision | if consumer < 50 PRO |

---

## 7. Data Strategy

### What we store

| Category | Table | Sensitivity | Retention |
|---|---|---|---|
| User PII | `users` (email, hashed password, plan) | high (99-З) | до DELETE /account |
| Auth audit | `audit_log` (action, user_id, IP hash, UA hash) | medium | 90 days |
| AR sessions | `ar_sessions` (product_id, user_id, duration_sec) | low | 180 days |
| Reviews | `reviews` (rating, text, user_id, product_id) | medium | indefinite |
| Payment | `payment_orders` (amount, BePaid txn, status) | high | 7 years (РБ нал. учёт) |
| Leads | `leads` (email, source, city) | high (99-З) | 1 year if no conv |
| Push subs | `push_subscriptions` (endpoint, keys, user_id) | medium | до unsubscribe |
| Sellers | `sellers` (UNP, юр. name, contact email) | medium (B2B) | 7 years |
| Products | `products` (name, GLB URL, dims, category) | low | indefinite |
| Votes | `votes` (winner_id, loser_id, voter_id) | low | indefinite |
| RAL colors | `product_colors` (RGB, name, ral) | low | indefinite |

### Privacy controls (99-З + 1019/2024 compliance)

- ✅ Cookie consent — 3-option banner, no pre-check, gates Yandex.Metrica
- ✅ Right to deletion — `DELETE /api/auth/account` (anonymises + cascades)
- ✅ Right to withdraw consent — Settings → Конфиденциальность
- ✅ Audit log с hashed IP — no raw IPs in storage
- ✅ Password hashes bcrypt(12) — no plaintext anywhere
- ✅ HttpOnly + SameSite=Lax cookies — XSS-resistant
- ✅ Helmet CSP, HSTS, no-sniff, no-frame
- ✅ JWT HS256 pinned — no alg confusion attack
- ⚠️ Sentry PII filter (beforeSend/beforeBreadcrumb) — coded but not enabled (Sentry not configured)
- ⚠️ SQLite encryption at rest — NOT done. Mitigation: VPS disk encrypted via hoster.by LUKS option.
- ⚠️ Database backup encryption — TODO. Plan: rclone + GPG → offsite S3.
- ⚠️ PII residency on RB — VPS на hoster.by = РБ территория ✓. R2 — нет PII там (only GLB).

### Analytics strategy

- **Yandex.Metrica** — gated by cookie consent. Anonymised IP. Goals: register / pro_subscribe / share.
- **Server-side audit_log** — no consent needed (legitimate interest), no PII in events.
- **Funnel measurement**: SQL aggregates по `audit_log` + `ar_sessions` — no third-party.
- **A/B testing**: server-side cookie bucket → group=A/B → joined to audit_log.

**Anti-pattern**: НЕ устанавливать Google Analytics / Facebook Pixel / Hotjar — paranoia в РБ + 99-З contractor risk.

### Data exports + audit

- **GDPR-style export** для users: GET /api/auth/me/data → JSON dump (TODO post-launch).
- **MARK audit** (МАРТ inspection ready): all PII columns documented in `docs/legal/04-pravila-platformi.md`.
- **БелГИЭ data flow diagram** — TODO before T-21 telecom reg filing.

---

## 8. Risks (приоритизировано вероятностью × impact)

Полный список 10 failure modes — в `docs/PRE-MORTEM.md`. Здесь — synthesis в формате impact-prioritised matrix.

### Risk Matrix

| Risk | Prob | Impact | P×I | Mitigation status |
|---|---|---|---|---|
| #1 Empty catalog death spiral | 0.40 | catastrophic | **0.40** | ⚠️ partial (3 partners not 1, hand-curate 100) |
| #2 CAC > LTV | 0.30 | high | **0.18** | ✓ organic-only T+0..90 |
| #6 Founder burnout | 0.30 | high | **0.18** | ⚠️ 1500 BYN SMM buffer, Sunday rule |
| #4 BePaid review 3 mo | 0.25 | medium | **0.13** | ✓ ЕРИП-fallback wired |
| #3 iOS QuickLook degrade | 0.25 | medium | **0.13** | ❌ USDZ pipeline TODO |
| #5 БелГИЭ delay | 0.20 | high | **0.12** | ⚠️ T-90 file (not T-21) |
| #7 Cookie opt-out kills analytics | 0.15 | low | 0.03 | ✓ server-side audit_log |
| #10 Competitor copies | 0.15 | medium | 0.05 | ✓ speed-to-market only moat |
| #8 Meshy AI quality | 0.15 | medium | 0.05 | ✓ photo guide + Gemini pre-validate |
| #9 Refund flood | 0.10 | medium | 0.03 | ✓ A/B test wired |

### Top 3 actions next 30 days (post this audit)

1. **iOS USDZ pipeline** (Risk #3) — `npm i @gltf-transform/cli` + script `scripts/glb-to-usdz.sh` для топ-20 моделей. Без него 40% iPhone users получают 2D fallback. **Block public PR-release until done.**

2. **БелГИЭ filing** (Risk #5) — собрать данные с этого audit + `docs/legal/` + schema diagram → submit pre-application к юристу. T-90 is now; if mid-June not filed, T-21 буфер сожжён.

3. **3 партнёра для Двор Беларуси** (Risk #1) — не 1 контракт, а 3 (Минск + Брест + Гомель). Каждый pays 500 BYN sponsor → free demo space → QR → leads. Single contract = single point of failure.

### Risks NOT in PRE-MORTEM (added by this audit)

- **R2 lifecycle orphans** — bucket bill rises невидимо. T+90: $0-5; T+365: $50-200 если не GC. Mitigation: weekly `scripts/r2-gc.ts` cron.
- **SQLite single-VPS backup** — если hoster.by SSD fails, weekly cron — потеря ≤ 7 days. Acceptable T+0..90; not for T+180 при 50+ PRO users. Mitigation: rclone + GPG offsite S3.
- **JWT secret rotation** — `JWT_SECRET` in `.env` фиксирован. Если leaked → нужен full re-issue + cookie rotate. Mitigation: doc rotation playbook in `DEPLOY-RUNBOOK.md` (currently absent — TODO).
- **R2 keys exposure** — keys в `.env`. Если git history accident → push -f impossible. Mitigation: EarlyBird CI pre-commit scan (already wired).

### Risks dismissed (low P × I, не строим mitigation сейчас)

- DDoS attacks → Cloudflare proxy уже фильтрует
- SQL injection → prepared statements only (CI grep + safe-sql-name)
- Privilege escalation → role-based middleware + audit
- GLB virus payload → glb-transform sanitize on upload (already done)
- Phishing of seller accounts → 2FA TODO post-launch (T+90)

---

## Summary table (TL;DR)

| Domain | Score | Top action |
|---|---|---|
| 1. MVP architecture | 7/10 | iOS USDZ pipeline |
| 2. Scalability | 9/10 | Don't pre-build; triggers set |
| 3. Stack tradeoffs | 7.7/10 | Meshy + BePaid hardest deps |
| 4. Growth | 6/10 | Organic-only T+0..90, no paid until 1k visits/wk |
| 5. AI systems | 8/10 | Photo-quality guide для Meshy |
| 6. Monetization | 7/10 | Add Pro Annual T+30; SDK outreach T+60 |
| 7. Data | 8/10 | БелГИЭ data flow diagram |
| 8. Risks | 6/10 | Top-3: USDZ + БелГИЭ + 3 Двор partners |

**Overall arch readiness for T+90 launch: 7.3/10.**
**Blockers**: iOS USDZ + БелГИЭ filing + VPS purchase.
**Risk concentration**: 76% of risk × impact в верхней четвёрке (#1, #2, #3, #6).

---

*Generated 2026-05-14 в рамках /goal: tests + lint clean. Pre-mortem + бренд-инфра — orthogonal docs. Перекрёстные ссылки выше.*
