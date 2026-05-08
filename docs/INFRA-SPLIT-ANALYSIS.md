# Анализ: разделение VPS на BY (PII) + EU (compute) — можно ли?

> Юр.: ООО «АйСоур», УНП 291943813, г. Брест.
> Контекст: 99-З + 152-З + ПП 575/2018 (трансграничная передача) + ПП 1019/2024 (хостинг ПД РБ).
>
> ⚠️ Не is официальная юр. консультация. Перед production-разделением — обязательная проверка с юристом РБ + DPO. Все ссылки на нормативку — мой best-effort interpretation, не оферта.

---

## TL;DR

**Юридически можно,** при соблюдении 4 условий:
1. Все ПД (PII) пользователей-резидентов РБ хранятся на VPS в РБ
2. EU-VPS обрабатывает только **анонимизированные / агрегированные / non-PII** данные
3. Любая трансграничная передача ПД (если случается) — с **явным согласием субъекта** (ст. 19 99-З) ИЛИ через стандартные договорные клаузулы
4. EU-страна должна обеспечивать «адекватный уровень защиты» (для ЕС GDPR это True)

**Операционно для нас сейчас — overkill.**
- У нас 0 EU compute workloads (Gemini / Meshy / Sentry — это SaaS на их инфре, не наша)
- Самостоятельный split добавляет latency 30-80ms BY↔EU, удваивает ops-cost, утраивает attack surface
- Решает проблему которой у нас нет

**Когда возвращаться к этому:** при self-host GPU (Hunyuan3D phase, T+90+) или если попадаем в RU-санкции которые ограничат BY-only.

---

## 1. Юридическая база (РБ)

### Закон №99-З — основной (защита ПД)
- **Ст. 1** — «Персональные данные» = любая информация, относящаяся к идентифицированному физлицу (email, IP, имя, платежи)
- **Ст. 5** — оператор ПД обязан обеспечивать защиту, конфиденциальность
- **Ст. 17** — субъект имеет право на информацию о месте хранения ПД
- **Ст. 19** — **трансграничная передача ПД** допускается:
  - С явного согласия субъекта, ИЛИ
  - Если страна обеспечивает «адекватный уровень защиты» (определяется уполномоченным органом — НЦЗПД), ИЛИ
  - На основании международного договора, ИЛИ
  - В рамках стандартных договорных клаузул

### ПП 575/2018 — трансграничная передача
- Уведомлять НЦЗПД о трансграничной передаче если получатель НЕ в стране с адекватной защитой
- ЕС / Швейцария / Канада обычно признаются адекватными

### ПП 1019/2024 — хостинг ПД (ужесточение)
- ПД граждан РБ должны храниться в **первой записи** (primary) на территории РБ
- Допустимы зеркала / резерв за границей при условии primary в РБ

### Закон №31-З — об электронной торговле
- Не запрещает использование зарубежной инфры для обработки заказов (как long как ПД primary в РБ)

### Что значит «обработка» vs «хранение»
- **Хранение** — primary copy данных. Должно быть в РБ.
- **Обработка** — вычисления над данными. Может быть в EU **если данные временные / анонимизированы / возвращаются в РБ после обработки**.
- Этот нюанс — ключевой для split-архитектуры.

---

## 2. Архитектура раздельного развертывания

### Предлагаемое разделение (твоё)

| Группа | Где | Что |
|---|---|---|
| **PII / Billing / Legal** | BY VPS (hoster.by) | auth, billing, user accounts, ПД, CRM, legal storage |
| **AI / Compute** | EU VPS | AI workloads, compute, background jobs, queues, API processing, agents, containers |

### Технически как это работает

```
                      Cloudflare DNS
                           │
            ┌──────────────┼──────────────┐
            │                             │
        ardesign.by                  api-eu.ardesign.by
        (BY VPS — primary)            (EU VPS — compute)
            │                             │
   ┌────────┼────────┐                ┌──┼──────┐
   │        │        │                │         │
 nginx   express   sqlite          gemini    queue
                     │              proxy    workers
              [PII / sessions]      [no PII]
                     │
                     │ ← PII tunnel (private VPN, mTLS)
                     ▼
              audit_log (BY only)
```

### Ключевые правила, чтобы не нарушить 99-З

1. **Primary хранение PII всегда в BY** — `users`, `sessions`, `payment_orders`, `ar_views`, `audit_log` живут в SQLite на BY-VPS
2. **EU-VPS получает данные обезличенно** — например, для генерации 3D через Meshy: передаётся только `image_data` без user_id или email; результат возвращается на BY и привязывается к user_id там
3. **Все cookies / auth tokens** через BY-домен, sameSite=lax
4. **Webhook'и от внешних сервисов** (BePaid) идут на BY-VPS
5. **Nightly export на EU** запрещён — primary не покидает BY

### Что НЕ нужно дублировать

- ❌ User PII на EU
- ❌ Cookies / sessions
- ❌ Платёжные транзакции
- ❌ audit_log

### Что МОЖНО на EU

- ✅ Stateless 3D conversion (image bytes → GLB bytes, никаких user IDs)
- ✅ AI inference (если обезличено)
- ✅ Background queue (если queue items не содержат PII)
- ✅ Static asset CDN (Cloudflare уже делает это)

---

## 3. Стоимость / выгода / риски

### Стоимость операционная (per month)

| Что | BY-only (текущее) | BY + EU split |
|---|---|---|
| BY VPS Cloud-3 | 35 BYN | 35 BYN |
| EU VPS (Hetzner CPX21) | — | ~€10 = ~30 BYN |
| Cloudflare Pro (для VPN/private routing) | 0 (free) | $20 = ~60 BYN |
| Доп. время на ops/maintenance | — | ~2 ч/нед × 50 BYN/ч = 400 BYN |
| **Total** | **35 BYN** | **~525 BYN** |

**15× дороже** при текущих workloads.

### Latency overhead

| Запрос | BY-only | BY + EU split |
|---|---|---|
| /api/health | <10ms | <10ms (BY) |
| Photo upload + 3D | 1-2 сек (Meshy direct) | 1-2 сек + 30-80ms RTT BY↔EU |
| AR view recording | <50ms | <50ms (BY) |
| AI designer query | 200-500ms (Gemini direct) | 200-500ms + RTT |

**Если EU-compute не self-host** (а проксирует к Gemini/Meshy), то latency overhead = **только** RTT, без выгоды.

### Риски split-архитектуры

| Риск | Вероятность | Mitigation |
|---|---|---|
| Случайная утечка PII на EU | Средняя | Жёсткий schema-level guard в коде; типизированный `PIIFreeData` тип |
| Failover проблемы (BY down → EU не может работать самостоятельно) | Высокая | Resilient design: EU stateless, всё state в BY |
| Latency скачки (RTT BY↔EU 30-300ms) | Высокая | Кэширование на BY-стороне |
| 99-З проверка не понимает архитектуру | Средняя | Документация архитектуры + DPO contact + готовый ответ для НЦЗПД |
| Двойная attack-surface | Высокая | Bastion host + WAF + private VPN |
| Sancion-related EU outage (если EU банки/CDN решат не работать с BY-юрлицом) | Низкая, но catastrophic | Хедж: BY-only как fallback |

---

## 4. Когда split действительно оправдан

| Триггер | Объяснение |
|---|---|
| **Self-host GPU AI** (Hunyuan3D / Stable Diffusion) | GPU дешевле в EU чем в РБ. Compute = stateless = можно вынести |
| **>10k DAU международной аудитории** | Edge servers в EU дают <50ms vs >200ms из BY |
| **B2B Enterprise SDK requirements** | Крупные международные клиенты могут требовать EU-residency их данных |
| **Sanction-resistant infra** | Если есть риск санкций на BY провайдеров — EU как fallback |

**Ничего из этого ещё не наша реальность.** Сейчас у нас:
- 0 GPU workloads
- 0 international DAU
- 0 B2B Enterprise клиентов
- Нет sanction risk на hoster.by (под санкциями только государственные банки, не commercial hosting)

---

## 5. Council вердикт

**🛡 BY law expert:**
- Юридически возможно при соблюдении строгого segregation
- 99-З допускает трансграничную обработку с явным consent
- НЦЗПД уведомление обязательно

**🔧 Backend Eng:**
- Сложность × 3 для solo dev. Distributed system без team — recipe для bugs.
- Нет HTTP/2 over private VPN out of the box — придётся настраивать вручную

**📊 PM:**
- Решает проблему которой нет. У нас 0 EU compute workloads.
- Time-to-market: split задержит launch на 4-6 недель

**💰 CFO:**
- 15× operational cost увеличение для 0 measurable benefit
- ROI отрицательный пока нет triggers выше

**Вердикт: НЕ ДЕЛАТЬ split сейчас.** Документировать в STRATEGY.md как Future Consideration. Триггер пересмотра — self-host GPU или sanction risk на BY-инфру.

---

## 6. Альтернатива — текущая архитектура (BY-only) уже compliant

Что у нас сейчас:
- ✅ Primary хранение PII в РБ (hoster.by)
- ✅ Cookies через ardesign.by (BY домен)
- ✅ External SaaS (Gemini/Meshy/Sentry) — для них мы передаём данные с явным consent (cookie banner gates Metrica; Meshy получает только image bytes без user identifiers; Sentry получает события без PII благодаря beforeSend filter)
- ✅ Cloudflare CDN — каpched static assets (не PII)

**Это уже 99-З compliant** без split. Нет нарушений. Нет риска. Нет дополнительных затрат.

---

## 7. Если когда-то делаем split — пошаговый план

```
Шаг 1: Заявление в НЦЗПД о начале трансграничной передачи
       (форма Ф-1, 30 дней рассмотрения)
Шаг 2: Обновить Privacy policy (PrivacyPage.tsx) — описать архитектуру
Шаг 3: Обновить consent в register form — отдельный checkbox для EU compute
Шаг 4: Поднять EU-VPS (Hetzner / OVH)
Шаг 5: Настроить private VPN BY↔EU (WireGuard)
Шаг 6: Refactor Express routes:
        - тип PIIFreeData<T> для всего что уходит на EU
        - сервис AnonymizationService на BY-стороне
Шаг 7: Smoke test межсервисный
Шаг 8: Канареечный рестриктед-rollout 1% трафика на EU compute
Шаг 9: Полный rollout если 0 incidents за 14 дней
```

Срок: **4-6 недель** один человек full-time.

---

*Документ — practical advisory. Перед production-внедрением split — обязательная консультация с юристом РБ + DPO + обращение в НЦЗПД.*
