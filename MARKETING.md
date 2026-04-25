# ARGentum — Маркетинг-роадмап

> Отобрано из [ericosiu/ai-marketing-skills](https://github.com/ericosiu/ai-marketing-skills).
> Держим только то, что применимо к B2C e-commerce + WebAR на рынке Беларуси.

---

## Q2 2026 — что делать прямо сейчас

### 1. SEO Ops (критично)

**Цель:** попасть в топ-10 по запросам «двери в интерьере AR», «примерить дверь онлайн», «двери межкомнатные Минск».

**Действия:**
- Собрать keyword gap vs argo.by, dveri.by, leroymerlin.by через Google Search Console + Ahrefs.
- Landing-страницы под long-tail: `/doors/entrance/belarus-pomezhkomnatnye-dveri-cena`, `/ar-primerka-dverey`.
- Schema.org: `Product` (price, availability, image) + `BreadcrumbList` на каталог.
- Sitemap.xml с priority=1.0 на топ-20 товаров.

**Метрика:** +200 органики/мес за 3 месяца.

### 2. Conversion Ops (критично)

**Цель:** поднять conversion с 3.2% → 5%.

**Действия:**
- A/B тест AR-кнопки на карточке товара: синяя pill vs outline (только что поменяли, замерим).
- Trust-блок на карточке: `Гарантия 2 года` + `Доставка 3 дня` (микро-иконки возле цены).
- Social proof над fold: `1 240 человек примерили за неделю` (берётся из `GET /api/ar/recent`).
- Убрать все шаги между «Примерить в AR» и «Купить» — сейчас 2 тапа, нужно 1.

**Метрика:** уменьшить bounce rate на /model/:id с текущего (замерить) на 20%.

### 3. Growth Engine (средний приоритет)

**Цель:** систематизировать эксперименты, не А/Б-тестить интуитивно.

**Действия:**
- Завести `experiments.csv`: гипотеза, варианты, метрика, ожидаемый lift, результат.
- 1 эксперимент в неделю минимум.
- Стартовые 4 гипотезы:
  - H1: Реферальная ссылка продавца даёт +20% к AR-просмотрам (refLink UTM-метки).
  - H2: DoorVote на каталоге увеличивает time on site на 40%.
  - H3: Уведомление «30 сек до готовности 3D-модели» уменьшает drop-off на /ai-door с 60% до 40%.
  - H4: Free AR лимит 3 → 5 не меняет конверсию в Pro (проверить через квоту).

### 4. Content Ops (низкий приоритет, но дешёво)

**Цель:** 1 статья в неделю для SEO + email.

**Действия:**
- Шаблоны в `docs/content-templates/`: how-to («как выбрать межкомнатную дверь»), сравнение («Porta vs Casaporte»), кейсы.
- Expert Panel: каждая статья проходит через скоринг (tech-writer, SEO, покупатель — роли для Claude).
- Минимум 90/100 на чек-листе перед публикацией.

### 5. Expert Panel (инструмент, не канал)

Используем как оценщик для всех сгенерированных текстов (описания товаров, legal-страницы, email).
Промпт: 3 персоны (SEO-специалист, потенциальный покупатель 35 лет Минск, юрист РБ по 99-З) → scored review → итерация до 90+.

---

## Явно НЕ берём из ai-marketing-skills

| Скилл | Почему не подходит |
|---|---|
| Outbound Engine, RB2B Router, Deal Resurrector, Cold Outbound Optimizer | B2B cold email — наш ICP это частные покупатели |
| Podcast Ops | Нет ресурса на подкаст, ROI непредсказуем |
| Team Ops, Finance Ops | Рано — команда <3 человек |
| Sales Playbook (value-based pricing $10K→$100K) | Средний чек BYN 800, не $10K |
| Revenue Intelligence (Gong, enterprise) | Нет sales-звонков в нашей модели |

---

## Инструменты (НЕ идут в продукт, только в pipeline)

- **Maestro (RunMaestro)** — оркестратор Claude-сессий. Отклонено: сольный девелопмент, польза от параллельных worktree ниже порога.
- **MiroFish** — симулятор социума на мультиагентах. Отклонено для рантайма: требует Python+Qwen+Zep Cloud, ~40 LLM-вызовов на прогон. Рассмотрим в Q4 для R&D эксперимента «как клиент выберет дверь в переписке с чат-ботом» — не сейчас.
- **modddif.com** — AI для 3D-артистов (текстуры, реконструкция, normal maps). Отклонено: наш пайплайн `Meshy AI: фото → GLB за 30 сек` работает. Держим как fallback если Meshy API деградирует.

---

## Следующие шаги

- [ ] Q2 week 1: настроить GSC, собрать keyword gap
- [ ] Q2 week 2: запустить `GET /api/ar/recent` в карточку товара (social proof)
- [ ] Q2 week 2: замерить bounce rate на `/model/:id` как baseline
- [ ] Q2 week 3: первый `experiments.csv` с 4 гипотезами
- [ ] Q2 week 4: первая SEO-статья прогонам через Expert Panel
