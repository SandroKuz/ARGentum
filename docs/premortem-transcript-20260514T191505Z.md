# Premortem — ARdesign Launch T+6 months

> **Method**: Gary Klein prospective hindsight, applied via `premortem` skill
> **Frame**: «Сейчас ноябрь 2026. Прошло 6 месяцев с запланированного launch. ARdesign не существует как работающий бизнес. Что произошло?»
> **Run date**: 14 May 2026 (T-90 from planned mid-August launch)
> **Companion**: `docs/PRE-MORTEM.md` (10-failure-mode table compiled earlier, this run uses Klein-method narrative agents)
> **Skill source**: cherry-picked from upload `premortem_skill_1.md`, installed at `.claude/skills/premortem/SKILL.md`

---

## Context gathered (no questions to user needed)

- **Что**: ARdesign — WebAR-каталог любых предметов интерьера/экстерьера для РБ. Launch T-90 (mid-August 2026). 19 BYN/мес PRO + B2B SDK 50-200 BYN/мес.
- **Для кого**: РБ-покупатели мебели/дверей (consumer) + retailers (B2B SDK).
- **Что значит успех T+6 мес (ноябрь 2026)**: ≥20 PRO subs + ≥3 SDK B2B клиента + ≥3 «Двор Беларуси» partners + break-even на 250 BYN/мес VPS opex.
- **Текущее состояние (May 2026)**: MVP работает локально, ООО АйСоур зарегистрировано 7 мая, VPS не куплен, банк-счёт не открыт, sellers не подписаны, USDZ pipeline только что shipped.

---

## Raw failure reasons (Klein method step 2)

8 жанровых угроз, специфичных к состоянию проекта на 14 мая 2026:

1. VPS-procrastination → launch slipped past Q3
2. «Двор Беларуси» провалился как канал
3. Burnout на месяце 4
4. Каталог не наполнился до 100 моделей
5. BePaid отказал в merchant review
6. Альфа-Банк не открыл счёт ООО или потребовал 8+ недель
7. МАРТ / Минсвязь жалоба → блокировка домена
8. Конкурент (Onliner / 21vek) скопировал концепт

---

## Deep-dive #1 — VPS Procrastination

### Story

May 14, 2026. Александр has a working MVP on his Linux dev machine, a freshly-registered ООО «АйСоур» (УНП 291943813, certificate dated May 7), and `docs/DEPLOY-RUNBOOK.md` with eleven numbered steps starting at "Купить VPS на hoster.by". He bookmarks the checkout page. This weekend. The MVP still has three rough edges — he'll polish those first. Polishing feels like progress. Provisioning feels like commitment.

June: refactors AR session hooks. July: optimizes GLB compression to −94.8%. August (the planned launch month): rewrites the seller dashboard. Every week the dev loop on localhost feels faster than the deploy loop would. The 250 BYN/mo recurring charge sits in his mind as "real money leaving an account that has no revenue yet" — so he keeps not signing up. БелГИЭ registration requires a domain pointed at live infrastructure; without a VPS, there is no infrastructure; without БелГИЭ, ardesign.by cannot legally serve users. The T-90 БелГИЭ window closes silently in his calendar. He doesn't notice because nothing breaks — there's nothing deployed to break.

By October the launch date has been "next month" four times. In November he renews the .by domain for another year, looks at the unprovisioned VPS checkout tab still pinned in Firefox, and closes it. Revenue: 0.

### Underlying assumption

Polishing code on localhost is launch progress, when in reality the regulatory clock (БелГИЭ T-90) only starts ticking after the VPS is purchased and DNS is live.

### Early warning signs

1. By June 1 2026, no charge from hoster.by appears on the Альфа-Банк statement.
2. `dig ardesign.by` returns NXDOMAIN or parking-page IP three weeks past the planned VPS-purchase date.

---

## Deep-dive #2 — «Двор Беларуси» Channel Failure

### Story

Event #1, Минск, June 2026 — солнечный субботний рынок крафта в Лошице. Партнёр (мебельный шоурум «Лофт-Брест») заплатил 500 BYN за стенд с iPad. За 6 часов QR отсканировали 47 раз. На `/try` зашло 41. Email оставили **двое**. Один — школьник, проверявший «прикольно ли». Второй — конкурент-мебельщик из Витебска. Conversion QR→email: 4.9%. Conversion email→PRO: 0%.

Event #2, Брест, August 2026 — фестиваль «Брест-Сити». Стенд зажат между фуд-кортом и сценой. 23 скана, 0 email. Партнёр сказал «попробуйте ещё в Гомеле». Event #3, Гомель, October 2026 — дождь, +6°C, фестиваль перенесли в крытый ТРЦ. Партнёр не приехал. 11 сканов, 1 email — администратор ТРЦ.

Итого: **1500 BYN sunk + 3 weekends + 380 км пробега, 3 email-лида, 0 paying customers**. Двор Беларуси — это discovery channel для жителей города, а не intent channel для покупателей мебели. Люди приходят гулять, есть драники и слушать музыку — не выбирать диван за 2000 BYN.

### Underlying assumption

«High foot traffic + wow-эффект AR» = качественные лиды, игнорируя что **интент к мебели формируется при ремонте/переезде, а не на фестивале с шашлыком**.

### Early warning signs

1. На первом event QR→email <1% (реальная норма для cold-traffic + email-gate = 0.3-0.8%) — продолжил вместо pivot.
2. Партнёр после event #1 не привёл ни одного клиента в свой шоурум — значит и для него канал мёртвый.

---

## Deep-dive #3 — Founder Burnout Month 4

### Story

By late May 2026, Александр was running on the same 60-70 hr/wk pace he'd held for three months — except now the surface area had tripled. БелГИЭ filing at T-90 collided with BePaid merchant review (8-12 weeks overlap), the first paying PRO customers needed support replies within 4 hours, and «Двор Беларуси» activations every second Saturday meant the Sunday-no-work rule lasted exactly two weekends. The 1500 BYN SMM buffer turned out to be wishful math: every usable freelancer in Minsk quoted 700-900 BYN/mo for part-time. The advisor retainer never happened — 600 BYN/mo competed directly with SMM, and SMM felt more urgent.

In July, the cognitive wall arrived quietly. Commits stayed at 25/wk but were increasingly trivial — README tweaks, dependency bumps. The real BePaid HMAC bug sat untouched for 11 days. By August 8, after a БелГИЭ clarification request landed on a Saturday during a Двор activation, Александр stopped opening the laptop for four days. Commits dropped to 2/wk. By month-end the project was effectively frozen.

### Underlying assumption

A 1500 BYN one-time buffer + self-imposed rules can substitute for actual organisational redundancy when there is literally no one else with commit access or BePaid credentials.

### Early warning signs

1. **Commit composition shift, not commit count** — ratio of trivial (docs/deps/comments) to substantive (routes/logic/bugfixes) inverts from 20/80 to 60/40 by week 6 post-launch.
2. **Sunday-rule breach within first 14 days post-launch** — any "just five minutes" reply on a Sunday before June 1 means the rule is cosmetic, not load-bearing.

---

## Deep-dive #4 — Catalog Stayed at 12 Models

### Story

Meshy AI math looked beautiful: $20/mo × 200 credits, even at 50% iteration overhead 100 models was "trivial." Reality by July 2026: 47 models attempted, 12 acceptable, $80 spent, pipeline graveyard of warped door handles and melted chair legs. Phone photos from manufacturer Telegram chats — lit by ceiling fluorescents, missing back-side coverage. Average attempts per usable model: 7. Average human time per model: 4.8 hours, not 1.

The seller funnel was worse. Five manufacturers accepted 50 BYN/wk × 4 weeks = 1000 BYN total. Two never uploaded ("ждём фотографа"). Two uploaded 3 SKUs each. One asked for refund: "у вас же никого нет." On launch day August 2026: 12 hand-made models + 8 seller SKUs. Yandex Metrica: 340 visitors week 1, 71% bounced. Repeat-visit cohort saw identical inventory and never came back.

### Underlying assumption

Meshy AI is a content factory when it is actually a content amplifier requiring already-good input photos and already-good curation labor we don't have.

### Early warning signs

1. **Week 2 of Meshy usage**: attempts-per-acceptable-model > 3 — we hit 7 and rationalized.
2. **First paid seller week 1**: zero SKUs uploaded by Friday — extension instead of refund + reassess price point.

---

## Deep-dive #5 — BePaid Rejected

### Story

Late May 2026, two weeks after ООО registration: application submitted. Portal acknowledged receipt. Dev side ready — `payment_orders` table as source-of-truth, HMAC-SHA256 webhook, idempotency keys. "Оплатить картой" rendered. It just had nowhere to POST.

Week 4: risk team requested 3 months of bank statements (none existed; account opened week 1), audited financial statements (entity 21 days old), proof of operational history. Week 8: MCC flagged as ambiguous — "AR e-commerce" mapped to no standard category; closest analogs (5969 direct marketing / 5734 software) carried chargeback histories BePaid wouldn't underwrite. Week 11: counter-offer — personal guarantor with property collateral OR 6-month rolling escrow (≈11,400 BYN). Week 12: formal rejection.

ЕРИП-only path was never pursued because it required separate AИС «Расчёт» agreement, and Александр had bet the runway on BePaid clearing. By November: 47 trial users clicked "Оплатить", saw BePaid error toast, churned. Zero revenue. `payment_orders` had 47 rows in `status='pending'`.

### Underlying assumption

A payment processor will underwrite a brand-new ООО with no operating history because the product is technically ready.

### Early warning signs

1. **Week 4 supplementary docs request** — when BePaid asks for bank statements that can't physically exist, application is in salvage mode.
2. **No parallel ЕРИП agreement filed by week 6** — single-vendor payment dependency with zero fallback.

---

## Deep-dive #6 — Альфа-Банк Bottleneck

### Story

Александр walked into Альфа 18 May 2026, eleven days after ООО registration: confident "1-2 weeks." Relationship manager handed 14-page compliance questionnaire. Three weeks later, AML officer called: 100% sole shareholder + sole director + sole payee pattern-matched almost exactly to a shell-company typology. Request #2: justify ОКЭД 62.01 ("computer programming") when model includes UGC + AR + consumer payments. Request #3: certified Russian translations of Cloudflare R2 ToS, Meshy AI agreement, Anthropic API ToS — 380 BYN, 12 business days.

Week 7: no account. Александр paid hoster.by VPS, three API subscriptions, BY domain renewal off personal Альфа card — 2140 BYN of business expenses entangled with personal. BePaid merchant application sat blank: required bank certification letter he couldn't produce. By week 10, application returned for "insufficient documentation of business model." Runway hit zero in November 2026.

### Underlying assumption

Альфа-Банк РБ will treat a one-person AR/3D SaaS like a normal IT ООО on standard 1-2 week timeline, when in fact solo-founder + foreign-API-heavy + consumer-payments triggers their highest-scrutiny AML path.

### Early warning signs

1. Relationship manager asks for ОКЭД clarification or hands over a supplementary AML questionnaire on first visit — bank signaling this is NOT a standard IT-ООО file.
2. Any request for certified translations of foreign contracts — at that point plan for 6+ weeks, not 2, and start parallel БСБ Банк application same day.

---

## Deep-dive #7 — МАРТ / Минсвязь Domain Block

### Story

On 14 October 2026, ardesign.by went public-facing five days ahead of T-21 buffer. Founder pushed soft-launch live assuming БелГИЭ confirmation "would arrive any day." On day 19, a competitor filed a complaint via Минсвязь hotline **115** alleging unregistered telecom information service. Routine check confirmed no T-90 entry. Domain suspension notice arrived 4 November.

Compounding: МАРТ received parallel complaint on 22 October from a user whose deletion request left their full name visible in a product review (the cascade-anonymise migration updated `users.name` to `[удалённый пользователь]` but missed the denormalised `reviews.author_name` snapshot). Same audit pulled network traces showing **Yandex.Metrica fired on first page load** — race condition where `<script>` injection happened before cookie consent gate resolved. Fines: 28 базовых величин (1036 BYN) + 60-day domain block. By the time block lifted in early January 2027, runway burned and two seller partners defected.

### Underlying assumption

«Belarusian regulators won't notice a small beta launch before paperwork clears — we'll backfill compliance during soft-launch window.»

### Early warning signs

1. **БелГИЭ T-90 application sitting в 'на рассмотрении' >14 days** without follow-up phone call to registrar — silent waiting is not progress.
2. **`audit_log` shows zero entries for `metrica_fire` events while production analytics show pageview counts** — Metrica firing pre-consent (gate bypassed).

---

## Deep-dive #8 — Onliner / 21vek Competitor Copy

### Story

June 2026: ARdesign riding high. USDZ pipeline shipped, slogan getting VK shares, a dev.by reporter pitched 2000-word feature: "Как брестский стартап делает WebAR-каталог." Александр gave 45-minute interview, name-dropped Meshy AI, proudly explained chicken-and-egg solved through manufacturer partnerships. Article ran July 3, hit Habr cross-post July 8, 14k views.

By July 12, Onliner's product team had read it twice. They already had 100k+ furniture SKUs, in-house frontend team of nine, BePaid pre-approved, relationships with three of our fifteen partner manufacturers. They didn't need our code — model-viewer is Apache 2.0. Their MVP shipped September 22 as "Onliner AR — примерь мебель дома." 21vek announced in beta two weeks later. By November our slogan was on three competitor landing pages. Traffic flattened at 8k MAU against Onliner's 280k AR-enabled sessions/month. Three of fifteen manufacturers went non-exclusive.

Pivoted to docs/SDK.md B2B Plan B (white-label SDK for mid-tier retailers Onliner ignored). Runway window collapsed from 14 months to 4.

### Underlying assumption

Our 9-month head start on AR tooling is a moat, when it is actually a free roadmap we are publishing to incumbents with 100× distribution.

### Early warning signs

1. **dev.by, vc.ru, or Habr journalist requests technical deep-dive interview** — incumbents read these for competitive intel, not consumers.
2. **Onliner or 21vek job postings mention "WebAR," "model-viewer," "3D-каталог," or "AR-команда"** on rabota.by or hh.ru — implementation lead time posting → ship roughly 90 days.

---

# PREMORTEM SYNTHESIS

## 1. The Most Likely Failure

**#6 Альфа-Банк Bottleneck** (P ≈ 0.45 by November 2026)

Реалистично: solo-founder + sole-employee + sole-shareholder + foreign API outflows — это **классический red-flag pattern для AML-офицеров любого банка в РБ**. Альфа НЕ откажет, но 6-10 недель compliance review — норма, не исключение. БСБ Банк, Технобанк — то же самое, possibly хуже. Сценарий из deep-dive #6 — это **не "вдруг отказали"**, это **дефолтный path** для нашей конфигурации owner/employee/business model.

И поскольку cascade зависит от банк-счёта (БепЕid → revenue → runway → продолжение), это **single-thread blocker**. Без банк-счёта ничего не двигается.

## 2. The Most Dangerous Failure

**#7 МАРТ / Минсвязь Domain Block** (P ≈ 0.20, damage ≈ catastrophic)

Менее вероятно (если БелГИЭ сделать честно), но **damage больше**: блокировка домена на 60 дней = effective endgame. Даже если потом разблокируют, repeat-visitors и SEO ranking сгорают, sellers default'аются, и медиа narrative («заблокированный стартап») невозможно отмыть. Это failure mode, который ВТОРОГО шанса не даст.

Это особенно опасно, потому что **trigger trivially**: один disgruntled user + один competitor + hotline 115 = старт.

## 3. The Hidden Assumption

> **«Я могу запараллелить все pre-launch блокеры — банк, БелГИЭ, BePaid, sellers, content — потому что у меня есть 90 дней.»**

Все 8 failure reasons имеют общую underlying assumption: что **сложные внешние процессы (банковский AML, regulatory review, merchant underwriting, partner onboarding) масштабируются параллельно**.

На самом деле они **строго sequential** в РБ:
1. Банк-счёт → 6-10 weeks
2. → БелГИЭ filing (требует юр. адреса + банка) → 4-8 weeks
3. → BePaid (требует банк-счёта + 3 мес истории) → 8-12 weeks
4. → Public launch (требует БелГИЭ + BePaid)

**Total true critical path: 18-30 weeks, not 13 weeks** (T-90).

Solo founder physically cannot launch by mid-August 2026 if the bank application starts mid-May. The honest launch date is **December 2026 - February 2027**.

## 4. The Revised Plan (concrete actions per failure)

| # | Failure | Mitigation | Deadline |
|---|---|---|---|
| 1 | VPS procrastination | **Купить VPS THIS WEEK (week of 14 May)**, поднять nginx с placeholder, заюзать домен. Cost-anchor: 250 BYN = ~$80 = меньше одного hour of dev time. | T+7 days |
| 2 | Двор Беларуси | **Pivot the channel BEFORE launch**: 1 partner pilot в Бресте на 200 BYN (не 500) тестирует QR→email конверсию. Если <1%, отменяем оставшиеся 2 events, экономим 1000 BYN на reallocate в Yandex Direct или влияющего поста. | T+30 days (one pilot, then decision) |
| 3 | Burnout | **Hire SMM contractor на 800 BYN/мес ДО launch**, не после. Использовать первый месяц для pre-launch контента + lead capture. SMM получает доступ к Twitter/VK/IG но НЕ к admin panel — никаких dual-key reqs. Сделать **co-founder offer 5-10% equity к опытному BY-маркетологу** (не нанимать). | T+14 days (post hiring offers) |
| 4 | Catalog 12 not 100 | **Pre-launch goal сместить с "100 models" на "30 models в 3 категориях" + 2 "anchor brands"** (известные BY-производители с 5-10 моделями каждый). Buy 2 photo-shoots по 250 BYN — лучше, чем Meshy на бытовых фото. | T+45 days (30 моделей готовы) |
| 5 | BePaid | **Параллельно открыть ЕРИП с первого дня банк-счёта** (через АИС «Расчёт»). Это backup payment rail. На сайте показывать оба варианта; PRO subscriptions начинать с ЕРИП-invoice (manual но работает); BePaid когда одобрят. | T+30 days (ЕРИП заявка) |
| 6 | Альфа-Банк | **Подать в Альфа + БСБ + Технобанк ОДНОВРЕМЕННО** на week 2 после регистрации ООО. Не "Альфа сначала". Параллельно делает критический path не sequential. Cost: 0 BYN дополнительно. | T+7 days |
| 7 | МАРТ / Минсвязь | **Soft launch (closed beta с email-gate) — да; public launch — только после БелГИЭ confirmation в руках на бумаге**. Никаких "запустим за 5 дней до T-21 buffer". Жесткое правило: paper before pixels. | До public launch |
| 8 | Onliner copies | **DO NOT do dev.by / Habr deep-dive interview pre-launch.** Press release должен быть marketing-faced (slogan, tagline, customer stories), не technical (Meshy, model-viewer, USDZ). **Speed-to-market is moat #1**: ship beta 30 days раньше, чем планировали. SDK B2B Plan B активировать **ДО** того, как Onliner запустит — outreach 5 mid-tier retailers (НЕ Onliner/21vek/Mile) до августа. | All pre-launch |

## 5. The Pre-Launch Checklist (5 things to verify BEFORE going public)

1. **Bank account active** — реальный business current account на ООО АйСоур, не personal Альфа карта. Test: payment from VPS provider visible on business statement.
2. **БелГИЭ confirmation в руках** — paper certificate / email с № регистрации, не "ещё на рассмотрении." If still pending, **DO NOT launch publicly** — only invite-only beta.
3. **Payment rail tested with real 1 BYN charge** — BePaid OR ЕРИП OR (ideally) both. Test: real card / real ЕРИП-invoice → `payment_orders.status='paid'` row → confirmation email sent.
4. **Catalog ≥30 models in ≥3 categories** — repeat-visit doesn't show identical inventory. Test: open `/catalog?category=furniture` on a fresh session, scroll, count unique items.
5. **Cookie consent + Metrica gating verified** — open ardesign.by in incognito Chrome DevTools Network tab, confirm `mc.yandex.ru/metrika/tag.js` does NOT fire before consent banner accept. Same for any third-party tracker.

---

## Bonus — what is NOT in this premortem (and why)

- **Meshy AI ToS changes / API shutdown** — vendor-out-of-business risk exists but P<0.05 in 6-month horizon (Series-B funded as of late 2025).
- **GDPR-style fines from EU** — irrelevant, we don't serve EU users; 99-З is the active regime.
- **Cloudflare R2 pricing hike** — possible but R2 bandwidth is essentially free at our scale; switching to S3 / Yandex Object Storage is 1 day of work.
- **DDoS / ransomware** — generic; Cloudflare proxy filters; out of scope для premortem of business viability.
- **Founder personal health emergency** — true risk but unbankable; mitigation = same as burnout (organisational redundancy).

---

*Generated 14 May 2026 by `premortem` skill. Companion data: `docs/PRE-MORTEM.md` (probability table), `docs/ARCHITECTURE-AUDIT.md` (8-domain readiness), `docs/STRATEGY.md` (positive view).*
