# DSAR Playbook — РБ 99-З Adapted

> **Source**: framework cherry-picked from
> `anthropics/claude-for-legal` → `privacy-legal/skills/dsar-response`
> (Apache 2.0). Adapted to Belarus PD law 99-З (not GDPR/CCPA).
> **Owner**: privacy@ardesign.by → escalate to юрист в Бресте for any request.

## Why this exists

99-З gives data subjects (RU: «субъект персональных данных») 5 explicit rights. Each has a 5-15 day SLA. Missing the SLA = МАРТ/Минсвязь complaint risk + fine 5-30 базовых величин.

The flow is the same for every request: classify → verify → locate → assess → respond → log. This playbook is a 1-page operational checklist — not legal advice.

## 99-З rights to data subjects

| Right | 99-З article | SLA from receipt |
|---|---|---|
| 1. Доступ — copy of own data + how processed | ст. 11 | 5 days (extendable by 15 with notice) |
| 2. Изменение — correct inaccurate data | ст. 13 | 7 days |
| 3. Прекращение — stop processing | ст. 12 | 5 days |
| 4. Удаление — delete data | ст. 12 | 5 days |
| 5. Отзыв согласия — withdraw consent | ст. 10 | 15 days (operator must stop processing) |

## Step-by-step (when a request comes in)

### Step 1 — Classify

Read request. Identify which right (1-5 above). If combined ("delete + give me my data first") → handle as TWO linked requests with the LATER deadline as deadline for both.

### Step 2 — Verify identity

Match request email against `users.email` in DB. If logged-in session → already verified. If not:

```
Send email reply:
«Здравствуйте, [имя].
Чтобы выполнить запрос, нам нужно подтвердить вашу личность.
Пожалуйста, ответьте с почты, привязанной к аккаунту в ardesign.by,
указав последние 4 цифры платежа (если вы Pro-подписчик) либо дату
создания аккаунта. Срок выполнения 5 дней не пауза.»
```

Note: SLA clock starts on request receipt, not on verification. Document the timeline in `audit_log`.

### Step 3 — Locate data (систем-by-systems list)

Walk ALL places we store user data:

| System | Where | Tables/keys |
|---|---|---|
| Production SQLite | `/var/lib/ardesign/ardesign.db` | `users`, `audit_log`, `ar_sessions`, `payment_orders`, `reviews`, `votes`, `leads`, `push_subscriptions` |
| SMTP outbound logs | hoster.by Yandex SMTP | Sender domain logs (~30 days retention) |
| Cloudflare R2 | bucket: products | only GLB/USDZ — no PII |
| Yandex.Metrica | metrica.yandex.com | anonymised IPs only, consent-gated |
| BePaid | merchant.bepaid.by | order history, last 4 of card |
| Sentry (when enabled) | sentry.io | error metadata, beforeSend filters PII |
| Backups | offsite GPG-encrypted | 90-day rolling |

Use script `scripts/dsar-export.ts` (TODO) which SELECT-joins all user_id-tagged rows into a single JSON dump.

### Step 4 — Exemption analysis

99-З §15 exemptions (when we CAN withhold or refuse):

1. **Государственная безопасность** — would compromise national security (rare for SaaS).
2. **Производство по уголовному делу** — active criminal investigation (court order required).
3. **Налоговые обязательства** — 7 years retention for `payment_orders` per Декрет №2 (Налоговый кодекс ст. 39). Deletion request: refuse for payment data, document the reason.
4. **Защита прав третьих лиц** — data that contains PII of OTHER users (e.g., a review someone wrote about another seller). Redact, don't delete the whole row.
5. **Не покончив с обязательствами** — if user has active subscription / unpaid invoice, deletion may be deferred until termination.

**Default**: deletion request → set `users.email = 'deleted_<id>@ardesign.deleted'`, `users.password_hash = ''`, cascade-anonymise `audit_log.user_id` to NULL, keep `payment_orders` rows with anonymised buyer. `DELETE /api/auth/account` does this. Verify the script execution log.

### Step 5 — Draft response

**Two letters** (matching the GDPR pattern adapted for 99-З):

#### 5a. Acknowledgement (send within 1-3 business days)

```
Subject: Получили ваш запрос на персональные данные — ardesign.by

Здравствуйте, [имя].

Получили ваш запрос [тип запроса] от [дата].

Согласно ст. [11/12/13] Закона РБ №99-З «О защите персональных данных»,
мы предоставим ответ до [дата + SLA].

[Если требуется верификация:]
Чтобы выполнить запрос, пожалуйста, ответьте с почты, привязанной к аккаунту.

[Контакт для вопросов:]
privacy@ardesign.by

С уважением, ARdesign
ООО «АйСоур», УНП 291943813, г. Брест
```

#### 5b. Substantive response (send by SLA deadline)

For **access**: JSON export attached (run `scripts/dsar-export.ts <user_id>`).
For **deletion**: confirm rows anonymised, list cascade tables, note exemptions.
For **correction**: confirm changes made (audit_log entry).
For **withdrawal of consent**: confirm processing stopped, list which features now unavailable.

### Step 6 — Log

Insert into `audit_log`:
```sql
INSERT INTO audit_log (user_id, action, metadata, ip, ts)
VALUES (?, 'dsar_completed', json_object('type', ?, 'sla_met', ?, 'response_sent_at', ?), ?, datetime('now'));
```

Keep a separate `dsar_log.csv` outside DB (in case DB itself is the request target):
```
date_received,date_responded,user_id_or_email_hash,type,sla_met,exemptions_claimed,handler_email
```

## Escalation triggers

Route to lawyer (юрист в Бресте) BEFORE responding if:
- Request mentions МАРТ, Минсвязь, прокуратура, суд, юрист
- Request comes from a media/journalist email domain
- Request is for >1 user (B2B mass-export demand)
- Request requires deleting payment data (налоговое право conflict)
- Request involves a deceased subject (наследственное право overlay)

## What does NOT trigger a DSAR

- Generic «удалите мой аккаунт» button click → `DELETE /api/auth/account` already handles; no human review needed.
- Bug report mentioning own data → support flow, not DSAR.
- Settings → Cookie consent toggle → already automated.

## What this playbook is NOT

- Legal advice (мы не юристы — escalate to retained counsel for any actual request)
- A substitute for `docs/legal/00-politika-konfidentsialnosti-99z.md` (the public-facing privacy policy)
- A replacement for proper MARK / БелГИЭ audit prep (handled separately)

## Related

- `docs/legal/00-politika-konfidentsialnosti-99z.md` — public privacy policy
- `routes/auth.ts` — `DELETE /api/auth/account` endpoint (cascading anonymisation)
- `docs/ARCHITECTURE-AUDIT.md` §7 — data inventory + retention table
- `lib/audit.ts` — audit_log helper

## Why we cherry-picked vs installed the full suite

`anthropics/claude-for-legal` is an 80+ agent enterprise legal suite assuming:
- GDPR/CCPA jurisdiction (not 99-З)
- Westlaw or legal-research MCP connector
- Matter-workspace machinery for multi-client firms
- Retained attorney on staff

We are a single-product SaaS in Belarus. Installing the full suite = noise. Cherry-picking the framework (acknowledgement-then-substantive letter pattern, systems-list walk, exemption analysis) into a 1-page operational playbook adapted to 99-З is the actual fit.
