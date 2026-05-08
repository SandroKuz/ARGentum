# ARdesign — Стратегия развития

> Версия 2.0 · Май 2026 · ООО «АйСоур», УНП 291943813, г. Брест.
>
> Связанные документы (single source of truth для каждой темы):
>   - launch + growth → `MARKETING.md`
>   - монетизация / SDK / unit economics → `MARKETING.md` Часть 2-3 + `docs/SDK.md`
>   - банк / эквайринг / налоги → `docs/BANK-ANALYSIS.md`
>   - операционные пилоты → `docs/PILOT-PLAYBOOK.md`
>   - бренд (логотип, голос, цвета) → `docs/BRAND-KIT.md`
>   - контент-производство → `docs/CONTENT-FACTORY.md`
>   - юридика РБ → `docs/legal/`
>
> **Этот файл** — карта верхнего уровня: концепция, 3-летний roadmap,
> технологические решения. Без операционных деталей (они в playbook'ах).

---

## КОНЦЕПЦИЯ — почему мы выиграем

### Северная звезда
```
Загрузка фото → 3D → AR → Купить
```
Это и есть PMF-гипотеза. Всё остальное (AI-дизайнер, SDK, programmatic SEO) — amplifiers поверх ядра.

### Рынок РБ (предметы интерьера + экстерьера)
- **Объём:** ~$300M/год (двери ~$150M + мебель + лестницы + заборы + окна + декор)
- **Онлайн-проникновение:** ~20% (растёт от 15% в 2024)
- **Конкуренты с WebAR-каталогом интерьерных товаров в РБ:** **0** — мы первые
- **Боль покупателя:** «Не знаю как [предмет] будет выглядеть в моей квартире / на моём участке»

### Наш ответ
```
Традиционный магазин: «Вот каталог, представьте сами»
ARdesign:             «Вот ваш предмет в вашем пространстве, прямо сейчас»
```

### Defensibility (что нас защищает)
1. **Time-to-first-3D** — 30-60 сек через Meshy AI vs 5 дней inhouse у конкурентов = 100×
2. **Каталог растёт сам** — продавцы загружают фото через `/api/import/csv`
3. **Programmatic SEO** — 36 city-scoped URL уже в sitemap, expandable до 100+
4. **bePaid + ЕРИП готовы** — конкуренту нужно 3 месяца на эквайринг
5. **99-З compliance из коробки** — конкуренту 1 месяц на cookie-banner / privacy / right-to-erasure
6. **Brand integrity** — реальное юр. лицо РБ (ООО «АйСоур», УНП 291943813)

---

## ROADMAP

### 2026 H1 — Запуск (где мы сейчас)
```
Май 2026 — выполнено:
  ✅ ООО «АйСоур» зарегистрировано (Брест, УНП 291943813)
  ✅ MVP: WebAR + universal interior/exterior каталог + 14 категорий
  ✅ Безопасность: bcrypt(12) + JWT HS256 + CSP + Helmet + audit_log
  ✅ Юр. документы (оферта / privacy / договор продавца / 99-З consent)
  ✅ BePaid: HMAC-SHA256 webhook + payment_orders source-of-truth
  ✅ Sentry с PII-фильтром (99-З compliance)
  ✅ Cookie-banner gates Yandex.Metrica (99-З ст. 5)
  ✅ Programmatic SEO: 36 city × category URL в sitemap
  ✅ AR-customisation: цвет (RAL-палитра) + размеры + сторона
  ✅ Логотип spark + brand kit + content factory
  ✅ Pilot playbook + bank analysis + SDK spec

Июнь 2026 — план:
  → Договор с Альфа-Банком (см. BANK-ANALYSIS.md)
  → Договор эквайринга bePaid (live shop_id+key)
  → БелГИЭ заявка (15 кал. дней)
  → hoster.by Cloud-3 (35 BYN/мес) — см. PILOT-PLAYBOOK.md
  → Pilot #1 «Двор Беларуси» — поиск партнёра-владельца квартиры в Бресте
  → Pilot #2 — 1 брестский цех (двери / лестницы)
  → 25 GLB-моделей готовы для launch'а
  → Cloudflare DNS на ardesign.by
```

### 2026 H2 — Product → Revenue
```
Q3 (июль-сентябрь):
  → Launch day: PH RU + VK + TG + Yandex.Zen + Habr + IH
  → Email-blast по leads из AR-оценщика (`/api/leads`)
  → Контент 2 поста/неделя × 4 канала (см. CONTENT-FACTORY.md)
  → KPI T+30: 500 уникальных/день, 3% конверсия в регистрацию, 1 000 BYN MRR
  → 50 активных продавцов, 500 моделей в каталоге

Q4 (октябрь-декабрь):
  → Yandex Direct (1500 BYN/мес тест)
  → 5 интерьер-блогеров × 200 BYN — посевной маркетинг
  → A/B тесты headlines (>1k visitors/wk даёт стат. значимость)
  → SDK pilot — первый магазин с embed
  → KPI T+90: 2 000 уникальных/день, 5% конверсия, 10 000 BYN MRR
```

### 2027 — Масштаб
```
H1:
  → ПВТ резидентство (после стабильных 50k BYN/мес — налог 9% + 1% от выручки)
  → Open API + SDK Pro tier ($200/мес)
  → Расширение в РФ — копия лендинга на ardesign.ru
  → Команда 3-5 человек (founder + dev + SMM + 3D-pipeline + sales)

H2:
  → SDK Enterprise — Onliner / 21vek / Mile интеграции
  → Native mobile SDK iOS+Android
  → Seed-раунд $200-500k
  → ARR target: $50-100k
```

---

## ТЕХНОЛОГИЧЕСКАЯ СТРАТЕГИЯ

### Текущий стек (зафиксирован)
```
Frontend:  React 19 + Vite 6 + TypeScript + Tailwind 4
Backend:   Express + SQLite (better-sqlite3 WAL)
AR:        @google/model-viewer 4.x — WebAR без приложения
Auth:      JWT HS256 + bcrypt(12) + HttpOnly cookies + session rotation
3D:        Meshy AI photo→GLB + meshopt/quantize/WebP (-94.8% размер)
Email:     Nodemailer (SMTP_HOST optional)
Payments:  BePaid / ЕРИП через bePaid
Hosting:   hoster.by Cloud-3 (Минск) — РБ-юрисдикция требование
Storage:   Cloudflare R2 для GLB (10 GB free)
CDN:       Cloudflare proxy (DNS + edge cache)
Errors:    Sentry с beforeSend PII-фильтром
Analytics: Yandex.Metrica (gated cookie consent)
CI/CD:     GitHub Actions (TS + audit + EarlyBird + SQL-grep + Playwright)
```

### Когда мигрировать
| Триггер | На что | Почему |
|---|---|---|
| >10k DAU | SQLite → PostgreSQL (managed на hoster.by) | Concurrent writes, complex aggregations |
| >5 000 моделей/мес | Meshy → self-host Hunyuan3D на GPU-VPS | Экономит $500/мес при volume |
| >100k visitors/неделя | Cloudflare Pages вместо Express dist serve | Edge-perf |
| BePaid отказ / scale | Stripe + Wise через зарубежный счёт | Только после 100+ продавцов в РБ |

---

## БИЗНЕС-МОДЕЛЬ — 6 потоков (см. MARKETING.md Часть 2)

| # | Поток | Когда | ARPU |
|---|---|---|---|
| 1 | B2C Pro подписка | Сейчас | 20 BYN/мес |
| 2 | Credit packs | Сейчас | 3-35 BYN once |
| 3 | Реферальная комиссия | После launch | 5% от продажи |
| 4 | Seller subscription | Phase 3 (T+30) | 50 BYN/мес |
| 5 | SDK licensing | Phase 4 (T+90) | $200-2000/мес |
| 6 | Premium 3D upgrade | Phase 3 | +50 BYN once |

**Проекция T+90:** ARR ≈ 102 000 BYN ≈ $32 000.

---

## КАКИЕ РИСКИ И КАК МЫ ИХ ХЕДЖИРУЕМ

| Риск | Mitigation |
|---|---|
| BePaid отказ в эквайринге | Fallback на ЕРИП-only через прямой банк (Альфа) |
| Meshy AI цены растут | `scripts/optimize-glb.ts` на нашей стороне; Hunyuan3D self-host как Phase 5 |
| Cloudflare DNS issues | Backup A-record на hoster.by IP |
| VK банит outreach | TG как первичный канал |
| 99-З проверка | Cookie-banner + audit_log + DELETE /auth/account уже compliant |
| Конкурент-копия | Time-to-market лидерство + brand «ARdesign» зарегистрирован |
| Падение оборотов на 50%/мес | Cash buffer = 6 мес runway (target 30 000 BYN на счёте) |
| Утечка данных | Sentry PII filter + audit_log + 99-З DPO contact |
| Пожар у партнёра-цеха | Не критично — мы платформа, не складуем продукцию |
| Founder-bus factor (1 человек) | Документированы: PILOT-PLAYBOOK / DEPLOY / smoke / CLAUDE.md |

---

## КОМАНДА — план найма

| Этап | Триггер | Кого нанимаем |
|---|---|---|
| Сейчас | — | Founder/CTO + AI-assisted dev |
| Этап 2 | MRR > 2 000 BYN/мес | + part-time SMM + part-time 3D-художник |
| Этап 3 | MRR > 10 000 BYN/мес | + sales (B2B продавцы) + продакт-аналитик |
| Этап 4 | ПВТ резидентство | + 2× разработчика + 3D-pipeline lead + маркетолог |

---

## НЕМЕДЛЕННЫЕ ДЕЙСТВИЯ — следующие 30 дней

См. полный T-21..T-0 чек-лист в `docs/PILOT-PLAYBOOK.md` § «Sequencing».

**TL;DR на эту неделю:**
- [ ] Заявка в Альфа-Банк (см. BANK-ANALYSIS.md «Day 1 после регистрации»)
- [ ] Параллельно — заявка в МТБанк (резерв)
- [ ] Покупка hoster.by Cloud-3 (35 BYN/мес)
- [ ] Cloudflare DNS на ardesign.by
- [ ] Outreach: 5 потенциальных партнёров «Двор Беларуси»
- [ ] Outreach: 3 брестских цеха (см. PILOT-PLAYBOOK.md скрипт)
- [ ] Запуск AR-оценщика lead-magnet на `/try`

---

## ANTI-PATTERNS — что НЕ делать (Council консенсус)

- ❌ Раздувать инфраструктуру до launch'а (Sharp/R2 → defer пока R2_BUCKET не куплен)
- ❌ Скрейпить конкурентов (legal/ethical risk + 0 brand value) — строим directory мы OWN
- ❌ Подписки на платный SaaS до validation (Higgsfield / Groq / Magnific) — CapCut + Meshy = 0 BYN
- ❌ Расширение в РФ до 100 продавцов в РБ — фокус на родном рынке
- ❌ Гонка за фичами без метрик engagement — gamification / drip только если PMF подтверждён
- ❌ Email-рассылки без 99-З consent — штрафы до 8 000 BYN

---

*Документ живой — обновлять перед каждой фазой.
Ссылки на детальные документы выше — они авторитетные. Тут только верхнеуровневая карта.*
