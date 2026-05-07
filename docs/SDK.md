# ARdesign SDK — B2B integration spec

> **Юр.:** ООО «АйСоур», УНП 291943813, г. Брест, Республика Беларусь
> **Контакт для интеграции:** support@ardesign.by · pay@ardesign.by
> **Статус:** draft · Phase 4 (T+90 после launch'а), готов к pilot integrations

---

## 1. Что это

Embeddable JavaScript SDK для интеграции ARdesign WebAR-каталога на сайты
e-commerce магазинов. Покупатель видит товар в каталоге магазина с
кнопкой «Примерить в AR» — клик открывает наш viewer, AR размещает
модель в комнате клиента, обратно возвращается на страницу магазина
с маркером «AR использовалось» (для конверсионной аналитики магазина).

## 2. Кому подходит

- Маркетплейсы РБ (Onliner, AlfaShop, Mile, [21vek.by](http://21vek.by/), Wildberries-BY)
- Интернет-магазины дверей / мебели / ремонта (50+ моделей)
- Дизайнерские студии (показ AR в портфолио)

## 3. Что НЕ нужно делать магазину

- ❌ Иметь свою 3D-команду
- ❌ Платить за GLB-конвертацию (Meshy AI на нашей стороне)
- ❌ Хостить большие файлы (CDN на нашей стороне)
- ❌ Поддерживать model-viewer / WebXR / iOS QuickLook

## 4. Минимальная интеграция (1 строка кода)

```html
<!-- 1. Добавить в <head> -->
<script src="https://ardesign.by/sdk/v1.js"
        data-key="ARD_PUB_yourpublickey123"
        async></script>

<!-- 2. Кнопка «Примерить в AR» рядом с товаром -->
<ar-button
  product-id="ваш-product-id"
  thumbnail="/path/to/image.jpg"
  name="Название товара"
  width-mm="900"
  height-mm="2050"
  depth-mm="40"
  category="entrance"
>
  Примерить в AR
</ar-button>
```

Виджет:
1. При клике делает запрос `POST /api/sdk/v1/match` с product-id
2. Если модель не найдена — показывает «Загрузите фото — мы сделаем 3D»
   (опциональная функция; магазин включает в data-attr)
3. Если есть — открывает наш AR-viewer в overlay над страницей
4. Закрытие → возврат на страницу + аналитика

## 5. Аутентификация

- **Public key** (`ARD_PUB_*`) — для frontend, выдаётся через Settings → API key
- **Secret key** (`ARD_SEC_*`) — server-side для webhooks / отчёты
- Обе ключа — на 1 продавца (не на 1 widget). Ротация — через UI.

## 6. Pricing tiers

| Tier | Цена / мес | Лимиты | SLA |
|---|---|---|---|
| **Free** | 0 BYN | 1 000 AR-views / мес | best-effort |
| **Pro** | $200 (~600 BYN) | 10 000 AR-views / мес | 99% uptime |
| **Business** | $0.05 / view | unlimited | 99.5% uptime + email support |
| **Enterprise** | от $2 000 | unlimited + SLA + custom domain + DPA | 99.9% + dedicated CS |

Лимиты сбрасываются 1-го числа каждого месяца. Превышение Free → soft-block
(виджет показывает «Лимит исчерпан, обратитесь к продавцу»). Превышение Pro
→ автоматический переход на Business биллинг с уведомлением.

## 7. SDK API surface (v1)

### Server-side endpoints (требуют public key)
| Endpoint | Цель |
|---|---|
| `POST /api/sdk/v1/match` | Проверить наличие GLB для product-id магазина |
| `POST /api/sdk/v1/upload` | Загрузить фото товара → 3D генерация (Meshy) |
| `GET /api/sdk/v1/status/:task_id` | Статус генерации |
| `GET /api/sdk/v1/colors/:product_id` | RAL + custom палитра |
| `GET /api/sdk/v1/og/:product_id.svg` | OG-card для шаринга |

### Webhook (server-to-server, требует secret key)
- `model_ready` — GLB готов
- `ar_view_recorded` — пользователь использовал AR
- `share_clicked` — пользователь поделился AR-скриншотом
- `inquiry_sent` — пользователь написал продавцу через AR-окно

### Frontend events (CustomEvent на ar-button)
- `ar:open` — viewer открыт
- `ar:placed` — пользователь разместил модель в комнате
- `ar:share` — пользователь поделился
- `ar:close` — viewer закрыт

## 8. Privacy / GDPR / 99-З

- SDK **не** собирает PII покупателя по умолчанию (только anonymous device ID)
- Магазин может передать `data-customer-id` для атрибуции — этот ID
  хранится только на нашей стороне с TTL 30 дней, не связывается с email
- Opt-out cookie respected — если пользователь отказался от трекеров на
  ardesign.by, эти настройки переносятся на embedded widget
- DPA (Data Processing Agreement) подписывается с Enterprise клиентами
- 99-З compliant: оператор персональных данных — ООО «АйСоур», УНП 291943813

## 9. CSP requirements (магазин обязан разрешить)

```
script-src    https://ardesign.by
frame-src     https://ardesign.by
connect-src   https://ardesign.by https://*.r2.dev
img-src       https://ardesign.by https://*.r2.dev
```

Для магазинов на Cloudflare Pages — automatic; для custom — гайд в
`https://ardesign.by/sdk/csp`.

## 10. Versioning

- SDK версии: `v1` (stable), `v2` (beta), `v0-rc` (preview)
- Major version в URL: `/sdk/v1.js` vs `/sdk/v2.js`
- v1 → v2 deprecation policy: 12 месяцев overlap с email-уведомлениями
- Breaking changes только в новой major версии (v3)

## 11. Implementation roadmap

| Veche | Что | Когда |
|---|---|---|
| v0.1 | Internal pilot — 1 пилотный продавец, hand-rolled embed | T+30 (post-launch) |
| v0.5 | Public alpha — Free tier, signup form, документация | T+45 |
| v1.0 | GA — Pro tier billed, webhooks, DPA template | T+75 |
| v1.1 | Enterprise customisation — custom domain, white-label | T+120 |
| v2.0 | Native mobile SDK (iOS / Android — для embedded в e-commerce apps) | T+180 |

## 12. Анти-паттерны (что НЕ строим в SDK)

- ❌ Серверный rendering чужого каталога — `match` ищет товар в нашей БД
  по seller_id, а не парсит чужой сайт. Если товара нет — show upload form.
- ❌ Custom branding в Free tier — наш бренд всегда видим в Free / Pro
  ($200). Только Enterprise может white-label.
- ❌ Cross-shop data sharing — SDK покупателя в магазине A не видит товары
  магазина B. Изоляция по seller_id strict.
- ❌ Продажа recommendations magazinau на основе данных конкурентов —
  тренируем AI ТОЛЬКО на opt-in данных.

---

*Phase 4. Pilot — после T+30 launch.*
