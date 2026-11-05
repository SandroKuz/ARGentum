# Конкуренты ARdesign — обзор 2026 (v2, проверено по живым страницам)

> Дата: 2026-11-04 · Автор: исследовательская сессия Claude · Статус: рабочий документ для роадмапа на 4 недели
>
> **Что изменилось против v1.** Первая версия собиралась только из веб-поиска: все сайты тогда были
> закрыты сетевой политикой. В этой версии 38 заданных URL открыты напрямую 2026-11-04. Полностью прочитана
> 31 страница, 6 отдали только JS-оболочку (title/meta), 1 не открылась. Дополнительно прочитаны 14 страниц
> с ценами (pricing-страницы, листинги Shopify App Store, курс НБРБ). Список в разделе «Источники».
>
> Пометки:
> **[сайт]** — прочитано на странице вендора 2026-11-04;
> **[сайт+]** — прочитано на соседней странице того же вендора (pricing, Shopify-листинг) 2026-11-04;
> **[поиск]** — из поисковой выдачи v1, в этой сессии не перепроверено;
> **[знание]** — общее знание автора, не перепроверено;
> **[репо]** — проверено в нашем коде.
>
> Курсы для пересчёта (НБРБ, 2026-11-04) [сайт+ api.nbrb.by]: 1 USD = 2,9779 BYN · 1 EUR = 3,3323 BYN ·
> 100 INR = 3,1410 BYN. Цены вендоров меняются часто, ниже указаны так, как они стояли на странице в эту дату.

---

## 0. TL;DR

- **Низ рынка оказался дешевле и плотнее, чем показал поиск.** Появились публичные прайсы для малых магазинов:
  BASE BROS — $0,50 за модель в месяц (минимум $20); Hangr — Free / $79 / $199 / $449 в месяц;
  GingXR — ₹15 000 в месяц за 25 товаров; N3D — €25 разово + от €10 в месяц за модель.
  Нижняя граница — не «$199 за 300 SKU» (Touchtry), а **$20–80 в месяц** [сайт+].
- **«Фото → 3D» стал стандартной функцией, а не нишей.** Его делают Hangr (1–4 фото, ~120 с), FurnAgent/Plattar
  («2D to 3D in days» с quality review), Imersian (AI 3D Creator), Cylindo (AI Master Asset), BASE BROS
  (шесть AI-движков, включая Meshy), N3D (люди, 5–10 рабочих дней). Само по себе «делаем 3D из фото» — уже
  не уникальное предложение. Наш клин уже: **точный масштаб для дверей и плоских товаров + русский язык,
  BYN, заявка производителю, хостинг в РБ**.
- **Imersian — визуализатор по фото комнаты от US$348 в месяц**, а не «$1 за модель». **Сайт Augmenta3D не
  работает** (Vercel `402 DEPLOYMENT_DISABLED`). Обе «ближайшие к нам» карточки v1 были неверны.
- **CTA внутри AR — общепринятая фишка** (Cylindo: «Embed CTA banners directly inside the AR view»; Touchtry:
  «Buy Now integration inside AR»). У нас её нет [репо], а сделать её дёшево. Это №1 на ближайшие 4 недели.
- Рекомендуемая цена для РБ: **Free (3 товара) → 49 BYN/мес (до 15 товаров) → 129 BYN/мес (до 75 товаров)**;
  3D для дверей и плоских товаров бесплатно, AI-3D с ручной проверкой 20 BYN за модель. Обоснование в §2.4.

---

## 1. Карточки конкурентов

Формат: *что/кому* · *как делают 3D* · *AR* · *UX* · *цена* · **релевантность** · *что поменялось против v1*.

### 1.1. Enterprise-конфигураторы (референс по UX, не рынок)

**3D Cloud (бывший Marxent)** — PDF + страница WebAR [сайт]
- Что/кому: 3D/AR и визуальный CPQ для крупных ритейлеров мебели, кухонь, ванных, террас. На странице
  указан La-Z-Boy: «350 configurable products and 4,000 material options».
- 3D: собственный 3D DAM. Модульный Sectional Configurator с drag-and-drop компонентов в 3D, бизнес-логикой
  цены и наличия, add-to-cart/quote.
- AR: «WebAR OnDemand» — покупатель конфигурирует и **скачивает shareable USDZ или GLB своей конфигурации**.
  Есть **несколько товаров в одной WebAR-сцене**, затем add-to-cart. QR-код на странице для перехода на
  телефон. Web AR SDK вызывается по `sku`/`clientId`/`apiKey`.
- Цифры вендора: AOV +30%, add-to-cart 18–35%, view-to-purchase 1–2% (PDF); 4 AR-просмотра за сессию,
  в 5 раз больше просмотренных товаров (страница AR). Запуск WebAR — **6–8 недель**.
- Цена: не публикуется. Продаётся бандлом «8 Apps, 1 Price».
- **Релевантность: низкая.** Берём идеи: «AR текущей конфигурации», сцена из нескольких товаров.
- v1 → v2: срок «10–12 недель» (поиск) на странице AR указан как 6–8 недель. Добавлены метрики из PDF.

**Threekit** — /3d-furniture-configurator [сайт]
- Что/кому: enterprise visual commerce. Кейс Crate & Barrel. В меню теперь есть отрасль **«Doors & Windows»**
  и AI-продукты (Sales Agent, Web Leads Agent, AI Visual Configurator).
- 3D: «input 3D models, colors, materials, and business rules» — параметрика поверх 3D-моделей клиента.
  Импорт SIF-файлов, ERP-интеграция.
- AR: «first platform that allows users to visualize not just size, but their own configured design in AR».
- Фишки: Virtual Photographer («thousands of product images»), автоматические manufacturing outputs
  (BOM, сборочные инструкции, CAD, раскрой).
- Цена: на странице нет.
- **Релевантность: низкая–средняя.** Двери и окна у них отдельная вертикаль, так что на нашей категории
  enterprise-игрок уже есть. Нам он не угрожает по цене и рынку.
- v1 → v2: подтверждено. Добавлены Doors & Windows и AI-позиционирование.

**iONE360** (Нидерланды) — страница AR [сайт] + pricing и 3D-моделирование [сайт+]
- Что/кому: конфигуратор + AR + автоматический CGI + рум-планнер для мебели/home & decor. В клиентах
  Richmond Interiors, El Corte Inglés, Habufa и **Faham Doors**.
- 3D: собственная услуга «3D model creation» и автоматический рендеринг. AR «No additional modeling or AR
  preparation costs» — AR строится из той же модели, что и конфигуратор.
- AR: веб, iOS + Android, «products are shown exactly as configured, in the correct dimensions».
- Цена [сайт+, 2026-11-04]: **Professional от €475/мес** (≈1583 BYN), AR как add-on;
  **Premium от €1135/мес** (≈3782 BYN), AR и автоматический CGI включены; Enterprise по запросу.
- **Релевантность: средняя** как ценовой ориентир: €475 — вход у нишевого EU-вендора.
- v1 → v2: цена найдена (в v1 «не найдена»). Стек three.js/WebXR на странице не упоминается, факт из v1 не подтверждён.

**VividWorks** (Оулу, Финляндия) — /industries/3d-furniture-configurator [сайт], /solutions/augmented-reality-for-furniture [сайт, частично], /pricing [сайт+]
- Что/кому: rule-based 3D-конфигуратор, visual CPQ, рум-планнер. Интеграции Shopify/Magento/WooCommerce/ERP/CRM.
- 3D: «Our team of 3D experts helps you at every step», внедрение «scoped separately».
- UX: варианты обновляются мгновенно, невалидные комбинации блокируются, цена и КП пересчитываются.
  На выходе BOM и print-ready файлы.
- Цена [сайт+]: Configurator **Starter €447/мес** ($547): 100 3D-ассетов, 60 000 просмотров в год,
  **AR включён**. **Pro €847/мес** ($1047): 1000 ассетов, модульность, API. Room Planner: €747 / €1197,
  в нём AR только на Enterprise. Внедрение оплачивается отдельно. Баннер «10% off first 12-month subscription».
- **Релевантность: низкая.** Показывает, сколько платит EU-рынок: от €447/мес плюс setup.
- v1 → v2: €447/€847 подтверждены. «Essential от $697» и «Shopify $922» на сайте не найдены, убраны.
  Уточнено, на каких тарифах есть AR.

**Configurix** (Ирландия) — /furniture-configurator-for-manufacturers [сайт]
- Что/кому: заказная разработка конфигуратора + «custom factory software» (CRM, замеры, BOM, заказы, счета)
  для шкафов, гардеробных, стеллажей, мягкой мебели.
- 3D: строится из «manufacturer's furniture systems, dimensions, connection rules, materials, price data».
- AR: «Optional web-based AR can place the saved furniture at **approximate** full scale… AR does not replace
  room measurement or installation validation». Это честная оговорка, её стоит перенять в нашем UX.
- UX: «Show us one furniture range… a price example» → scope. Форма из 2 шагов: данные, затем слот в календаре.
- Цена: на странице нет.
- **Релевантность: низкая.** Референс по честному копирайту про точность AR.
- v1 → v2: в v1 «данных нет». Теперь компания и продукт описаны.

**Salsita** (Прага) — salsita.ai [сайт]
- Что/кому: конфигураторы для производителей (Siemens, Middleby, Kilo, L'Atelier Paris, Azenco, Easysteel).
  На странице: «30+ configurators live».
- 3D: «Send us your product files: 3D models, PDFs, CAD or STEP». Прототип конфигуратора привозят **на
  демо-звонок**. На выходе BOM, cut list, DXF/STEP для ЧПУ.
- AI: ассистент «that configures, not just recommends» — меняет 3D по тексту или голосу в рамках правил.
- Срок «1–2 months». Цена: «Each plan costs less than one full-time hire», цифр нет.
- AR: на главной **не упоминается**.
- **Релевантность: низкая.** Полезный приём продаж: «пришли ссылку — придём на звонок с прототипом».
- v1 → v2: «от $25 000 разово» (GetApp) на сайте не подтверждено.

**INHAABIT** (Австралия) — inhaabit.com [сайт]
- Что/кому: 3D-конфигураторы + AR для мебели, уличных кухонь, street furniture, пергол. Кейсы Sheridan, Samios.
- UX: «Drag & drop parts to build any 3D configuration», real-time pricing, Room Planner, 360°.
  Онбординг: «Chat with our friendly team».
- Цена: нет. Размер команды и год основания на главной не указаны.
- **Релевантность: низкая–средняя.**
- v1 → v2: формулировка «Instant AR» и «команда ~6 человек» на главной не найдены, оставлены как [поиск].

**Roomle Rubens** — кейс MOEBE [сайт]
- Что: кейс модульных стеллажей MOEBE (Копенгаген), 50+ дизайнов.
- Цифры вендора/клиента: **60–70% продаж стеллажей идут через конфигуратор**, часто во время онлайн-консультаций
  со screen-sharing. E-commerce даёт около 50% оборота.
- AR: «With just one click… bring their individually configured sofa to life».
- UX: «Save, revisit, and share designs». Архитекторы скачивают 3D-файлы. Автоматические списки компонентов.
- На странице есть ссылка «Check your 3D Data for free» — бесплатная проверка 3D как лид-магнит.
- **Релевантность: низкая–средняя.** Главная мысль: конфигуратор продаёт **вместе с живым продавцом**.
- v1 → v2: добавлены цифры кейса и паттерн консультаций.

**KonfigEAR** (Хихон, Испания) — /industries/furniture [сайт]
- Что: 3D-конфигуратор + CPQ. Клиенты Kalustekundit, Ligne Roset.
- AR: «Place furniture in real rooms with AR on mobile or desktop… accurate scale».
- UX: drag-and-drop layout, collision checks, сохранение конфигураций в CRM для follow-up.
- Цена: нет.
- **Релевантность: низкая.**

**Cylindo** (Дания) — главная + /platform/products/augmented-reality [сайт]
- Что/кому: «AI visual commerce platform for furniture brands» (Polly Products, MAKE nordic, Life Outdoor Living,
  Landscape Forms, EQ3).
- 3D: **по сложности товара выбирается один из четырёх путей**: «Cylindo 3D Master Asset, AI Master Asset,
  ingested 3D model, or existing media». Плюс AI lifestyle imagery «without another photoshoot».
- AR: Safari (iOS) и Chrome (Android), «one tap»; выбранная конфигурация переносится в AR;
  **«Embed CTA banners directly inside the AR view… to "Add to Cart" without leaving AR»**; **QR-коды на
  печатных каталогах, direct mail, в шоуруме и на киосках**. «Cylindo AR ships with every Cylindo Master Asset».
  Заявлено «33x adoption» web-AR против app-AR (вендор).
- Аналитика: «Built-in analytics track how every visual performs».
- Цена: на сайте нет, /pricing отдаёт 404.
- **Релевантность: средняя.** Лучший референс по AR-UX: CTA в AR и QR в офлайне.
- v1 → v2: **AR не отдельный платный add-on, а входит в каждый Master Asset.** Производство 3D не сводится к
  «студия по фото и образцам», к нему добавлен AI-путь.

**VNTANA** — /3d-furniture/ [сайт]
- 3D: «Simply Upload Existing 3D Designs or VNTANA 3D Experts Can Build your Library». Платформа
  «automatically creates 3D web versions… with built in Augmented Reality». Встраивание через iFrame или API.
  «All models appear true to size».
- Позиционирование сместилось: в меню Physical AI Infrastructure, Industrial Manufacturing, Gaming.
- Цена: на странице нет.
- **Релевантность: средняя.** Наш GLB-пайплайн на `@gltf-transform` + meshopt делает то же [репо].
- v1 → v2: «$500/$3000 в месяц» (TrustRadius) на сайте не подтверждено, оставлено как [поиск].

**FabriqOS** — app.fabriqos.io/en/ [сайт, только meta — JS-приложение]
- По meta: «Design furniture in SketchUp and in your browser. Connect configuration, quoting and workshop documents».
- **Релевантность: средняя (как идея).** Это инструмент для **цехов**: SketchUp → КП → документы для мастерской.
  Подсказка: малые цеха РБ, у которых есть SketchUp, могут отдавать нам модели. Подробностей нет, страница
  рендерится JS-ом. Корневой fabriqos.io не ответил.

### 1.2. «Фото → 3D» и AR-плагины для малых и средних магазинов (ближе всего к нам)

**Hangr** — /verticals/furniture [сайт] + /pricing [сайт+]
- Что/кому: Shopify-приложение «photos → interactive 3D viewer» для SMB. Слоган: «built for the rest of you»,
  то есть не для enterprise. Счётчик «847 furniture models generated this month».
- 3D: **«Send 1-4 product photos… Our AI pipeline produces a high-fidelity 3D model in around 120 seconds»**.
- UX на карточке: переключение цветов, материалов, состояний (open/closed/assembled); **кликабельные хотспоты**
  с выносками материалов и механизмов; **«Exact length, width, and height directly on the 3D model»**.
- Установка: «Paste one Liquid snippet… Live in 10 minutes». «No credit card».
- AR: в описании продукта **собственного AR нет**, AR упоминается только в чужой статистике (Wayfair и др.).
- Цена [сайт+, 2026-11-04]: **Free $0** (1 товар, 1000 просмотров в мес) · **Starter $79/мес** (10 товаров,
  4000 просмотров) · **Growth $199** (40 товаров, аналитика) · **Pro $449** (100 товаров). Годовая оплата
  примерно на 20% дешевле.
- **Релевантность: высокая** как референс онбординга и UX. Размеры на модели у нас уже есть [репо].
- v1 → v2: подтверждено, что это мебель и photo→3D. Найдены цены. AR не подтверждён.

**Touchtry RoomFit** (Джайпур, Индия) — /furnitures/ [сайт] + /pricing [сайт+] + Shopify-листинг [сайт+]
- Что/кому: **мультивертикальный** AR try-on: украшения, одежда, обувь, очки, макияж, часы, мебель.
  Shopify и WordPress/WooCommerce.
- 3D: продавец загружает .glb («.glb uploads are simple, and no theme changes»). Enterprise-флоу:
  «Catalog Onboarding: map each SKU to its 3D asset. We ensure accurate scale… 3D creation… at enterprise scale».
  AR или 3D включаются **отдельно для каждого товара**.
- UX: «Buy Now integration inside AR», кастомизация кнопки, отзывы и оценки после примерки, QR «Scan to View in AR».
- Цена [сайт+, 2026-11-04]: **Starter $199/мес** (300 AR-SKU, 20 000 AR-просмотров) · **Basic/Grow $349**
  (700 SKU, 75k) · **Advanced/Scale $649** (1500 SKU, 200k) · Enterprise по запросу. Free только для
  dev-магазинов, 15 дней триала. На Shopify с 13.04.2026, **0 отзывов**.
- **Релевантность: средняя** (была «высокая»). Это не мебельный специалист, а try-on-платформа для всех
  категорий, и сам продавец должен принести 3D.
- v1 → v2: Starter $199/300 SKU подтверждён. Добавлены остальные тарифы, мультивертикальность, страна,
  «Buy Now inside AR».

**Imersian** (Сидней) — /product/visualizer [сайт] + /pricing [сайт+] + Shopify-листинг [сайт+]
- Что/кому: **визуализатор по фото комнаты** для Shopify-магазинов: мебель, ковры, полы, обои, картины,
  свет, уличная мебель.
- Флоу покупателя: кнопка на PDP → **загрузить или сфотографировать комнату** → «spatial AI reads the floor,
  the walls and the scale» → покупатель тащит, вращает и масштабирует товар → **Magic Eraser убирает старый
  диван** → кнопка **«View in AR»** показывает QR и открывает AR на телефоне.
- 3D: «Every product gets a model built from your existing photos». **Ковры, картины, обои, полы и плитка
  конвертируются бесплатно**, мебель тратит кредиты (в Shopify-листинге: «$1 per model 3D model for furniture»).
  Онбординг и QC делает команда Imersian, go-live «within 2 weeks».
- Кабинет (Imersian Portal): продавец выбирает, какие кнопки показывает визуализатор; отчёты по сессиям,
  взаимодействиям и конверсиям.
- Цена [сайт+, 2026-11-04]: **Room Visualizer от US$348/мес при 12-месячном контракте** (€300; ≈1036 BYN):
  500 SKU, 1000 загрузок комнат в месяц, безлимит 3D/AR-просмотров. **AI Shopping Assistant от $35/мес** —
  отдельный продукт. Триал: демо на 10 своих товарах. Shopify: 5.0, 10 отзывов.
- **Релевантность: высокая** как референс фото-визуализатора и «плоские товары бесплатно».
- v1 → v2: **главная ценовая ошибка v1.** «Бесплатная установка, $1 за модель, $35/мес» неверно:
  $35 — это чат-ассистент, визуализатор стоит от $348/мес на год. $1 — доплата за мебельную модель.
  Ядро продукта — фото комнаты, а не AR.

**N3D** — configurator.n3d.agency [сайт]
- Что/кому: фотореалистичный 3D-конфигуратор + AR на PDP для мебельных брендов. Клиенты на странице: Varier,
  **Mebli Karpat (meblikarpat.com.ua, Украина)**.
- 3D: «Send photos, CAD files or samples… **typically 5–10 business days per product**». Делают люди:
  моделирование, PBR-материалы, логика опций, «Quality review on real devices».
- Установка: «one small JS snippet… usually a 10-minute job». **Три паттерна встраивания:** маленькая кнопка
  3D на фото товара / встроенный блок прямо на PDP / слайд-ап поверх страницы с добавлением в корзину.
- Фишки: материалы переключаются в один тап; «Configuration analytics — which materials buyers favor».
- Цена [сайт, 2026-11-04]: **Model setup от €25 за модель разово** (≈83 BYN) + **подписка от €10 за модель
  в месяц** (≈33 BYN): хостинг, CDN, AR, аналитика, безлимит просмотров. Финальная цена — фиксированная
  смета после демо.
- **Релевантность: высокая.** Ближайший по модели игрок: «пришлите фото — сделаем 3D и встроим», с прайсом
  за модель и клиентом из соседней страны.
- v1 → v2: в v1 «данных нет». Теперь это один из главных ценовых ориентиров.

**FurnAgent** (= Plattar, «Powered by Blippar») — furnagent.com [сайт]
- Что/кому: 3D/AR/конфигуратор/рум-планнер для мебельных брендов, «since 2015». Отзывы адресованы Plattar
  (BROSA, Vortex Spas, Accent Group NZ).
- 3D: **«AI-POWERED CATALOG DIGITIZATION — From 2D to 3D in Days, Not Months… Quality review workflows…
  No expensive 3D scanning required»**.
- AR: «true-to-scale AR placement… no app required».
- Furnagent Studio: AI lifestyle-фото «room scenes in seconds», без фотосессий.
- Цифры вендора: конверсия до +58%, возвраты −35%, корзина +40%.
- Цена: на странице нет, /pricing отдаёт 404.
- **Релевантность: средняя–высокая.** Тот же «фото → 3D + AR + AI-фото», но в enterprise-упаковке.
- v1 → v2: в v1 «данных нет».

**GingXR / RoomantAR** (Газиабад, Индия) — gingxr.com [сайт] + /pricing [сайт+]
- Что/кому: turnkey browser-AR для мебельных ритейлеров, ресторанов (блюда на столе в натуральную величину)
  и недвижимости. Отзывы от небольших индийских шоурумов (Narsons, Design World).
- 3D: «We turn your products into true-to-scale 3D models and host them on your white-label storefront».
  «Automated next-gen digitisation».
- AR: «Native ARKit via Quick Look», браузер. Вход: **QR на столе, ссылка в чате, страница товара**.
- Цена [сайт+, 2026-11-04]: **Starter ₹15 000/мес** (≈471 BYN): до 25 AR-товаров, 500 AR-сессий в месяц.
  **Business ₹30 000** (≈942 BYN): 100 товаров, 2000 сессий, API. Enterprise по запросу.
- **Релевантность: высокая.** Ближайший аналог «emerging market + малые шоурумы + 3D делаем мы».
  Ценой за AR-сессию хорошо обосновывать лимиты в тарифах.
- v1 → v2: найдены цены и модель «3D делаем мы + white-label витрина».

**BASE BROS** — basebros.com [сайт] + /pricing [сайт+]
- Что/кому: браузерная студия 3D-AR: загрузи GLB или сгенерируй AI-моделью, настрой материалы и свет,
  опубликуй страницу.
- 3D: «Text to 3D and Image to 3D across six… engines: **Meshy, Tripo, Rodin, Hunyuan, TRELLIS and Pixal3D**».
- Фишки: AR-страница с логотипом и стилем кнопки; аналитика «viewer engagement, AR sessions, device breakdown
  and geographic data»; QR, embed, Public API v2.
- Цена [сайт+, 2026-11-04]: **Free** (3 модели, водяной знак) · **Pro $0,50 за модель в месяц, минимум $20**
  (40 моделей). AI-генерация и загрузка GLB стоят одинаково.
- **Релевантность: средняя.** Это ценовой «пол» рынка: $0,50 ≈ 1,5 BYN за модель в месяц. Показывает,
  что генерация через Meshy — commodity.
- v1 → v2: в v1 «данных нет».

**Augmenta3D** — augmenta3d.com/furniture-ar **[не открылся: HTTP 402 `DEPLOYMENT_DISABLED`, корень домена тоже]**
- Хостинг (Vercel) отключён. Описание в v1 опиралось на сторонние директории [поиск]. **Не используем как
  ориентир, пока сайт не поднимется**: компания может быть неактивна.

### 1.3. Визуализация по фото комнаты, room commerce (fallback и допродажи)

**Clavis AI** (Сиэтл) — /retailers [сайт]
- Что/кому: white-label AI-дизайн комнаты по фото для ритейлеров + B2C-приложение.
- Флоу: фото или план комнаты → «Photorealistic designs from your catalog» (только реальные SKU) →
  **shop the look или quote request**. Для каталогов без цен заявка вместо корзины, как у нас.
- Под капотом (описано на странице): эмбеддинги товаров 1024-d, «функциональная таксономия» ролей в комнате,
  генерация с фото реальных товаров как референсами.
- Кабинет: воронка «AI-tool visits → designs → quotes → pipeline», флаг «рендерят, но не покупают».
- Срок: «live in ~4 weeks». Заявлено +15–25% конверсии (вендор). Цена: нет.
- **Релевантность: средняя.** Сильный референс по **аналитике** и по «заявке вместо корзины».

**RoomLab.app** — /features/replace-furniture [сайт]
- B2C/риелторский AI: фото комнаты + **до 13 фото мебели** → каждая заменяет соответствующий предмет.
- Честная оговорка в FAQ: «It is a visual AI preview, not a measured layout».
- Цена [сайт, 2026-11-04]: Personal **$15 разово** (150 кредитов ≈ 15 изображений), Pro $20/мес,
  Ultra $49/мес, Premium $99/мес. Одно изображение ≈ 10 кредитов, 4K +10. «More than 6,900 users registered».
- **Релевантность: средняя.** Механику «замени свой диван» берём для fallback.
- v1 → v2: цены уточнены («~$100/мес премиум» → $99).

**Proptexx** — retail.proptexx.com [только JS-оболочка: title «PropTexx View-in-Room Portal»] + proptexx.com [сайт+]
- Сместились к **инфраструктуре для порталов недвижимости**: «Retailers fund it, and portals earn from the space».
  View in Room для ритейлера: клик по дивану → загрузить или сделать фото → диван в фото комнаты.
- **Релевантность: низкая–средняя.** Модель «ритейл платит за размещение в фото объявлений» интересна для
  связки с Kufar/Realt, но это далеко за 4 недели.
- v1 → v2: «+48% qualified interactions» на прочитанных страницах не найдено.

**Arbuz** — arbuz.ai [сайт]
- «Room Commerce Engine»: выбрать товар → **сканировать комнату** → допродажа сочетающихся товаров из каталога
  → shop the look. «One script tag», возврат в корзину магазина.
- Аналитика с пошаговым drop-off: «28 of 100 sessions ended before a room was viewed. Review that first step».
- Цена: на демо. **Релевантность: средняя** — референс воронки.
- v1 → v2: в v1 «данных нет».

**RoomMuse Studio** — roommusestudio.com [только meta, JS-приложение]
- По meta: «3D room scanning, multi-product configuration, and connected commerce» для мебельных брендов.
  В sitemap одна страница (lastmod 2026-09-25). **Релевантность: низкая, данных мало.**

### 1.4. Генеральные 3D/AR-студии (no-code)

**Vectary** — /agencies/ [сайт] + /pricing [сайт+]
- Браузерный 3D-редактор: AR по ссылке, embed, QR, конфигураторы, аннотации, CAD-импорт.
- Цена [сайт+]: Free; цены Starter и Team на странице рендерятся JS-ом и не прочитались. **App-free AR,
  Viewer API и WebXR указаны только в Business (custom)**.
- **Релевантность: низкая–средняя.**
- v1 → v2: «$12–25/мес платные» на сайте не подтверждено. AR не на дешёвых тарифах.

**XR Designer** (xrdesigner.app) [сайт] — no-code студия web-AR: поверхности, изображения, лица, небо, GPS.
Free to start. **Низкая.**
**RVeal** (rveal.io) [сайт] — no-code web-AR/3D-кампании, бесплатный аккаунт. **Низкая.**
**MetaFront** (metafront.tech) [только meta] — браузерная студия AR-клипов, шоу, AR-вывесок. **Низкая.**

### 1.5. Нерелевантные (образование, инженерия, стенды)

| URL | Что на странице [сайт] | Релевантность |
|---|---|---|
| apps.apple.com/…/arcade-topology | ARCADE: Topology — Vision Pro, обучение топологической оптимизации | низкая |
| school.projotech.com/immersiview | ImmersiView — AR/VR для инженерного образования (ProjoTech, Тампа/Дубай) | низкая |
| academicar.com/ar-for-engineering | AcademicAR: CAD (GLB/OBJ/STL/FBX/STEP) → web-3D + AR + стабильный QR; сечения, хотспоты, замеры | низкая (идея QR для печати) |
| cadmio.io/students | Cadmio — iPad CAD-визуализатор + бесплатный iPhone Viewer с AR (первый запрос: 429, повтор прошёл) | низкая |
| boothdesign.app | Бесплатный 3D-дизайнер выставочных стендов: 4 вопроса → 3D → ссылка со счётчиком открытий → QR-AR → «отправить застройщику за КП» (www-домен: ошибка TLS, корень открылся) | низкая по рынку, **высокая как референс онбординга** |
| idealab.ai/idea-query | Только meta: «Explore ideas…» — поисковик стартап-идей | низкая |

### 1.6. Локальные / СНГ-игроки (в этой сессии не перепроверялись)

URL из этой группы не было в списке, данные из v1 оставлены как есть, **[поиск]**:
- **Wildberries AR-примерка**: продавец сам загружает 3D в ЛК, бесплатно. Мебель включена с 2025.
  Цифры «+20–30% конверсии, −2× возвратов» без первоисточника. Главный «бесплатный» конкурент, но 3D WB не делает.
- **«Союз-М 3D: Маркетплейс мебели»**: нативное приложение-витрина фабрик, доступ по QR фабрики.
- **IKEA Kreativ**: скан комнаты + стирание мебели (в РБ IKEA официально нет [знание]).
- **Planner 5D**: планировщик с AR, каталог 5000+ предметов.
- **Hoff, Divan.ru, Лазурит, Пинскдрев, 21vek.by**: собственной AR в выдаче не найдено, проверить вручную.
- Новое из живых страниц: **N3D работает с украинской фабрикой Mebli Karpat**. Западный вендор с прайсом
  в евро уже заходит на рынок соседних стран.

---

## 2. Синтез на 4 недели

### 2.1. Как конкуренты делают 3D и сколько это стоит за SKU

| Подход | Кто (по живым страницам) | Цена за SKU (если указана) | Срок | Вывод для ARdesign |
|---|---|---|---|---|
| **AI photo→3D, самообслуживание** | Hangr (1–4 фото, ~120 с), BASE BROS (6 движков, вкл. Meshy), Imersian AI 3D Creator | Hangr: входит в тариф (2–8 «welcome credits»); BASE BROS: $0,50/мес за модель; Imersian: $1 за мебельную модель | минуты | Commodity. Наш Meshy: Pro $20/мес за 1000 кредитов, «up to 100 assets», т.е. ≈$0,20 (≈0,6 BYN) за сырую модель [сайт+ meshy.ai]. Ценность не в генерации, а в **проверке масштаба и QA** |
| **AI + ручная проверка (done-for-you)** | FurnAgent/Plattar («quality review workflows»), Imersian («our team handles onboarding and quality checks»), Cylindo AI Master Asset, GingXR | Imersian: $1 + подписка; остальные по запросу | дни, go-live ≤2 нед. (Imersian) | **Наша основная модель** для мягкой мебели, декора, садового |
| **3D-художники по фото, CAD или образцам** | N3D, iONE360 (3D model creation), VNTANA («3D Experts»), Cylindo 3D Master Asset | **N3D: от €25 разово** (≈83 BYN) | 5–10 раб. дней (N3D) | Только для «витринных» SKU пилотов |
| **Свой GLB или CAD → автооптимизация** | Touchtry (.glb), VNTANA, AcademicAR (STEP/STL/OBJ), BASE BROS, Salsita (CAD/STEP) | ~0 + подписка | минуты | Для цехов с Базис/K3/SketchUp (паттерн FabriqOS). Пайплайн у нас уже есть [репо] |
| **Плоские товары бесплатно / шаблоном** | **Imersian: «Rugs, wall art, wallpaper, tiles and flooring are converted free»** | 0 | мгновенно | Подтверждено рынком: плоское дешевле всего. У нас это **двери, зеркала, панели, ковры, картины, плитка**. Генератора у нас **нет** [репо] |
| **Параметрика + правила** | Threekit, VividWorks, Configurix, KonfigEAR, Roomle, Salsita | setup отдельно + €447+/мес | 1–2 мес. (Salsita) | Не делаем, максимум лайт-модули позже |

**Итог по 3D.** В 2026 рынок уже не спорит, «можно ли сделать 3D из фото»: все так делают, и стоит это
центы. Отличаются две вещи: (а) **гарантия масштаба** (Touchtry: «We ensure accurate scale»; Configurix
честно пишет «approximate»); (б) **кто проверяет качество** (FurnAgent, Imersian, N3D — люди). Наш
авто-масштаб по введённым Ш×В×Г [репо] закрывает (а). Для (б) нужен экран сравнения «фото против 3D» с
одобрением продавцом. Для дверей нужен шаблонный генератор: Meshy там не нужен.

### 2.2. UX-паттерны, которые стоит скопировать (конкретно)

**A. Онбординг продавца**
1. **Hangr — «10 минут до живой карточки».** Экран: «Send 1-4 product photos» → прогресс генерации ~120 с →
   готовый вьюер → сниппет. Free без карты, 1 товар. *Копируем:* мастер «1–4 фото + Ш×В×Г → 3D за пару
   минут → ссылка и кнопка для сайта», первый товар бесплатно.
2. **BoothDesign — 4 вопроса вместо формы.** Размер → расположение → назначение → логотип и цвета. Потом
   «Advanced mode» для полной настройки. *Копируем:* первый вход продавца = «Что продаёте (категория)? →
   Город → Фото товара → Размеры». Карточки товаров, реквизиты и прочее — потом.
3. **Imersian Portal — продавец выбирает кнопки.** В кабинете можно включить или выключить «HD render»,
   «View in AR» и т.д. и видеть сессии, взаимодействия и конверсии. *Копируем:* в кабинете переключатели
   «показывать цену / кнопку заявки / телефон», рядом мини-аналитика по товару.
4. **Touchtry — AR/3D отдельно на каждый товар** и «map each SKU to its 3D asset». *Копируем:* в списке
   товаров статус 3D (нет → в работе → на проверке → опубликовано) и тумблер «показывать AR».
5. **Salsita / N3D — «пришлите ссылку на товар».** Демо-звонок сразу на продукте клиента. *Копируем для
   продаж:* «Пришлите ссылку на свою дверь в Instagram/Kufar — через час пришлём AR-ссылку». Лид-магнит без
   кода, как Roomle «Check your 3D Data for free».

**B. Страница товара у покупателя (порядок элементов)**
1. **N3D — три режима входа** (кнопка 3D на фото / встроенный блок / слайд-ап). У нас embed.js 1.0 открывает
   новую вкладку [репо]. Достаточно добавить режим «кнопка на фото».
2. **Hangr — размеры на модели + хотспоты.** Ш/Г/В на модели у нас уже есть [репо]. Хотспотов с
   выносками («петли скрытые», «шпон дуба», «фурнитура AGB») нет.
3. **Cylindo — «View in AR» одним тапом + CTA внутри AR + QR для печати.** После установки товара в
   комнате баннер «Add to Cart» прямо в AR. *Копируем:* баннер «Оставить заявку · 450 BYN».
4. **Imersian — fallback для десктопа:** «загрузить фото комнаты» → разместить → Magic Eraser → «View in AR»
   (QR на телефон). У нас QR на телефон есть (`QrToPhone`) [репо], фото-визуализатора нет.
5. **Clavis — «заявка вместо корзины»** для каталогов без онлайн-оплаты и **трекинг заявки до
   источника**. Наша InquiryModal [репо] совпадает с моделью. Нужно добавить атрибуцию «заявка после AR».
6. **Configurix и RoomLab — честная подпись точности.** «AR показывает примерно в натуральную величину,
   перед заказом замерьте проём». Для дверей это важно юридически и для возвратов.

**C. Аналитика продавца**
- **Arbuz:** пошаговый drop-off на 100 сессий. **Clavis:** visits → designs → quotes → pipeline + «смотрят,
  но не покупают». **BASE BROS:** AR-сессии, устройства, география. **N3D:** какие материалы выбирают.
  *Копируем:* воронка «просмотр карточки → 3D → старт AR → поставили в комнате → заявка» + доля
  устройств без AR.

### 2.3. Топ-12 «вау»-фич: влияние для РБ ÷ трудозатраты на нашем стеке

Трудозатраты: **S** ≤2 дня · **M** 3–5 дней · **L** >1 недели (соло, React + model-viewer + Express).

**Уже есть, не переделываем** [репо и бриф]: размерные линии на модели (bbox, реальные мм) — то, что Hangr
продаёт как ключевую фичу; авто-масштаб GLB под введённые Ш×В×Г; `embed.js` «Примерить»; AR-аналитика
просмотров (`ar_views`); форма заявки продавцу (`InquiryModal`); `QrToPhone`, `ScreenshotBtn`,
`SocialShareMenu`, `SaveToRoom`, `BeforeAfter`, `ColorPicker`/RAL, `ArCustomize`, `MeasurementGuide`,
Meshy-интеграция, AI-designer на Gemini.

| # | Фича | Кто делает (живые стр.) | Усилие | Статус у нас |
|---|---|---|---|---|
| 1 | **CTA внутри AR: «Оставить заявку · цена BYN»**. iOS: баннер Quick Look через параметры фрагмента `ios-src` (`callToAction`, `checkoutTitle`, `price`) [знание, проверить на устройстве]. Android и fallback: по `ar-status` → выход из AR открывает `InquiryModal` | Cylindo, Touchtry | S | **нет** (`InquiryModal` есть, в AR не вызывается) |
| 2 | **Шаблонная 3D для плоских товаров** (двери, зеркала, панели, ковры, картины, плитка): Ш×В×Г + фото фасада + 4 угла → GLB/USDZ за секунды, масштаб 1:1 | Imersian (плоские бесплатно) | M | **нет** |
| 3 | **Мастер «фото → 3D» со статусами и одобрением продавцом**: 1–4 фото + размеры → прогресс → сравнение «фото против 3D» бок о бок → «одобрить» или «на доработку» | Hangr, FurnAgent, Imersian, N3D | M | **частично** (Meshy + авто-масштаб есть; экрана сравнения и статусов нет) |
| 4 | **Free-тариф + онбординг из 4 вопросов** (первый товар в AR за 10 минут, без карты) | Hangr Free, BASE BROS Free, BoothDesign | S | **частично** (`OnboardingPage` есть, бесплатного тарифа для продавца нет; `pricing.ts` описывает покупательский paywall) |
| 5 | **Воронка AR для продавца**: карточка → 3D → старт AR → `object-placed` → заявка; доля `failed` по устройствам | Arbuz, Clavis, BASE BROS, Imersian | S | **частично** (`ar_views` + `AnalyticsPage` есть; шагов воронки и связи с заявками нет) |
| 6 | **Печатный QR для шоурума и каталога** (A6-табличка: фото, «Наведите камеру — дверь у вас дома», QR на AR) | Cylindo (print, kiosks), GingXR (QR на столе), AcademicAR (стабильный QR) | S | **частично** (`QrToPhone` только для десктопа) |
| 7 | **Хотспоты-выноски на модели** (продавец ставит 2–4 точки: «скрытые петли», «шпон дуба») | Hangr, AcademicAR, Vectary | S | **нет** |
| 8 | **embed.js 1.1: режим «кнопка на фото товара»** + UTM для атрибуции заявок | N3D (3 паттерна), Arbuz («one script tag») | S | **частично** (embed.js 1.0) |
| 9 | **«Покажи семье»: ссылка на AR-сцену/скриншот со счётчиком открытий** для продавца | BoothDesign («see how many people opened it»), Roomle (save/share) | S | **частично** (`SocialShareMenu`, `SharedRoomPage`; счётчика нет) |
| 10 | **Авто-фото из GLB** (5 ракурсов на белом + 1–2 AI-интерьера) для Kufar/Onliner/Instagram | Threekit Virtual Photographer, Cylindo AI imagery, FurnAgent Studio, Imersian Design Studio | M | **нет** |
| 11 | **Реальные варианты материалов**, которые переносятся в AR (`KHR_materials_variants`) | Cylindo, N3D, iONE360, Threekit | M | **частично** (RAL-тонировка, `SellerColorManager`) |
| 12 | **Визуализатор по фото комнаты** (fallback для десктопа и Android без ARCore) + «ластик» старой мебели, с подписью «примерно» | Imersian, Proptexx, RoomLab, Clavis | L | **нет** (AI-designer на Gemini — основа) |

**План на 4 недели:**
- Нед. 1 — №1, №5, №6 (все S, бьют прямо в заявки и аргумент продления).
- Нед. 2 — №2 (двери — ядро каталога, Meshy не нужен).
- Нед. 3 — №3 + №4 (онбординг: продавец без 3D получает AR сам).
- Нед. 4 — №7, №8, №9.
- №10–12 после пилота, по данным воронки.

**Не копируем:** CPQ/BOM/ERP (Threekit, VividWorks, Salsita, Configurix), нативные приложения, LiDAR-скан
комнат (Arbuz, RoomMuse), мультипродуктовые AR-сцены (3D Cloud), Vision Pro/VR, рекламную сеть в фото
(Proptexx). Всё это дорого и не нужно малому производителю в РБ.

### 2.4. Цены: бенчмарки и рекомендация в BYN

**Что берут за продавца в месяц** [сайт/сайт+, 2026-11-04; пересчёт по курсу НБРБ на ту же дату]:

| Вендор | Вход | Лимит товаров | ≈ BYN/мес | ≈ BYN за товар/мес | 3D входит? |
|---|---|---|---|---|---|
| BASE BROS Pro | $20 | 40 | 60 | 1,5 | AI-генерация или свой GLB |
| Hangr Free | $0 | 1 | 0 | — | да (AI) |
| Hangr Starter | $79 | 10 | 235 | 23,5 | да (AI) |
| Hangr Growth | $199 | 40 | 593 | 14,8 | да (AI) |
| Touchtry Starter | $199 | 300 | 593 | 2,0 | **нет**, свой GLB |
| GingXR Starter | ₹15 000 | 25 | 471 | 18,8 | да («we turn your products into 3D») |
| N3D | €10 за модель + €25 setup | — | 33 за модель | 33 (+83 разово) | да (люди, 5–10 дней) |
| Imersian Visualizer | $348 (12 мес.) | 500 | 1036 | 2,1 | да; мебель $1 за модель, плоские бесплатно |
| VividWorks Starter | €447 | 100 ассетов | 1490 | 14,9 | setup отдельно |
| iONE360 Professional | €475 | безлимит | 1583 | — | услуга отдельно |

Наблюдения:
- Там, где 3D делает вендор, **цена за товар 15–33 BYN в месяц** (Hangr, GingXR, N3D).
  Где продавец приносит свой GLB, она падает до **1,5–2 BYN** (BASE BROS, Touchtry).
- **Входной билет у SMB-вендоров 0–$80**, у специализированных мебельных — $199–$348.
- У всех есть **бесплатный вход**: Hangr Free (1 товар), BASE BROS Free (3 модели), Touchtry 15 дней,
  Imersian демо на 10 товарах.

**Рекомендация для Беларуси** (это гипотеза для проверки на 5–10 пилотных продавцах, а не расчёт по данным о
платёжеспособности в РБ: таких данных в этой сессии не было):

| Тариф | Цена | Что входит | Логика |
|---|---|---|---|
| **Витрина** (Free) | 0 BYN | до 3 товаров в каталоге, AR, заявки, брендинг ARdesign в embed | Как Hangr Free / BASE BROS Free. Убирает страх «а вдруг не сработает» |
| **Мастерская** | **49 BYN/мес** (490 BYN/год) | до 15 товаров, embed без брендинга, печатные QR, воронка AR | Около 1/5 Hangr Starter ($79 ≈ 235 BYN за 10 товаров). Чуть ниже пола BASE BROS ($20 ≈ 60 BYN) |
| **Фабрика** | **129 BYN/мес** (1290 BYN/год) | до 75 товаров, приоритетная модерация 3D, хотспоты, авто-фото (когда будут), выгрузка заявок | ≈1,7 BYN за товар — уровень Touchtry/Imersian за товар, но с 3D от нас |
| **3D-производство** | двери и плоские товары — **0 BYN** (шаблон); AI-3D + ручная проверка — **20 BYN за модель**, первые 3 бесплатно; ручная доводка художником — по смете | | N3D берёт €25 ≈ 83 BYN за setup, сырой Meshy ≈ 0,6 BYN. 20 BYN покрывает 10–15 минут QA и даёт ценник в 4 раза ниже N3D |

Примечания:
- В `src/lib/pricing.ts` сейчас **покупательский** paywall: 3 бесплатные примерки → 15 за 20 BYN → PRO
  49 BYN/мес, помечено как демо [репо]. Продавческие тарифы — отдельная сущность. Название «PRO» лучше не
  переиспользовать, чтобы покупатель и продавец не путались. Файл в этой сессии не менялся.
- Годовая оплата «2 месяца в подарок» — так же поступают Hangr (−20%) и Imersian (−10%).
- Лимит считать в **товарах**, а не в AR-просмотрах: малому продавцу непонятно, что такое «20 000
  просмотров», а GingXR и Touchtry считают обе величины.

---

## 3. Источники

### 3.1. Прочитаны полностью (31 из 38 заданных URL, 2026-11-04)
```
3dcloud.com/wp-content/uploads/2026/01/sectional-configurator-home-furnishings-overview.pdf  (PDF, pdftotext)
www.threekit.com/3d-furniture-configurator
www.ione360.com/features/augmented-reality-for-furniture/
www.vividworks.com/industries/3d-furniture-configurator
configurix.com/furniture-configurator-for-manufacturers
salsita.ai
inhaabit.com
www.roomle.com/en/rubens/use-case-moebe
konfigear.com/industries/furniture
3dcloud.com/products/augmented-reality-furniture-solutions/
www.cylindo.com/platform/products/augmented-reality/
touchtry.com/furnitures/
www.gingxr.com
www.cylindo.com
furnagent.com
configurator.n3d.agency
www.hangrsolutions.com/verticals/furniture
www.vntana.com/3d-furniture/
apps.apple.com/us/app/arcade-topology/id6742103633
school.projotech.com/immersiview/
academicar.com/ar-for-engineering
www.cadmio.io/students            (1-я попытка: 429 bot-check; повтор — 200)
www.imersian.com/product/visualizer
www.clavisai.app/retailers
roomlab.app/en/features/replace-furniture
arbuz.ai
www.vectary.com/agencies/
www.boothdesign.app               (www: TLS-сертификат не совпал; boothdesign.app без www — 200)
www.xrdesigner.app
rveal.io
basebros.com
```

### 3.2. Открылись, но только JS-оболочка или meta (6)
```
app.fabriqos.io/en/                                   — title + meta
www.roommusestudio.com                                — title + meta (+ sitemap.xml)
retail.proptexx.com                                   — только title «PropTexx View-in-Room Portal»
metafront.tech                                        — title + meta
www.vividworks.com/solutions/augmented-reality-for-furniture — только hero-блок
idealab.ai/idea-query                                 — meta, «The search form is loading»
```

### 3.3. Не открылся (1)
```
www.augmenta3d.com/furniture-ar   — HTTP 402 «Payment required / DEPLOYMENT_DISABLED» (корень augmenta3d.com — тоже 402)
```

### 3.4. Дополнительно прочитано для цен (не из заданного списка, 2026-11-04)
- vividworks.com/pricing · ione360.com/pricing/ · ione360.com/services/3d-model-creation/
- hangrsolutions.com/pricing · touchtry.com/pricing/ · apps.shopify.com/touchtryroomfit
- imersian.com/pricing · apps.shopify.com/imersian · vectary.com/pricing/ (цены Starter/Team рендерятся JS-ом)
- basebros.com/pricing · gingxr.com/pricing · meshy.ai/pricing · proptexx.com
- api.nbrb.by — официальные курсы USD/EUR/INR на 2026-11-04
- Не открылись: fabriqos.io (соединение не установлено), cylindo.com/pricing/ (404),
  furnagent.com/pricing и /digitization (404)

### 3.5. Перенесено из v1 без перепроверки [поиск]
Wildberries AR, Союз-М 3D, IKEA Kreativ, Planner 5D, Hoff/Divan.ru/Лазурит/Пинскдрев/21vek
(источники v1: hi-tech.mail.ru, habr.com, vc.ru, oborot.ru, apps.apple.com, engadget.com, planner5d.com,
retail.ru, rustore.ru). Также VNTANA $500/$3000 (TrustRadius), Salsita «от $25 000» (GetApp),
INHAABIT «команда ~6 человек».

> Перед питчем или решением о цене проверить вручную: поведение баннера Quick Look (`callToAction`) и
> `quick-look-button-tapped` в нашей версии model-viewer на реальном iPhone; жив ли Augmenta3D;
> цены Vectary Starter/Team (рендерятся JS-ом); наличие AR у Hoff/Divan.ru/21vek/Пинскдрев.
