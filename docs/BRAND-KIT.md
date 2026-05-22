# ARdesign — Brand Kit

> Юр.: ООО «АйСоур», УНП 291943813, г. Брест.
> Бренд: ARdesign · Slogan: «Сначала примерь. Потом купи.»

---

## 1. Логотип — анализ всех вариантов

### Что было показано (3 user reference)

| # | Стиль | Тех-pros | Тех-cons | Brand-fit |
|---|---|---|---|---|
| 1 | Тёмный glossy aperture | Mature, photography metaphor | "Корпоративный" для B2C | Tech B2B сильнее B2C |
| 2 | White + futuristic font | Distinctive, премиум-feel | Custom-font плохо масштабируется на 16px favicon | Premium-tech, но малочитаем |
| 3 | Rainbow ribbon | Joyful, B2C-friendly | **Generic 2020s SaaS** (Eventbrite/Stripe), gradient не печатается 1-цветом, форма "пятиконечная звезда" — accidental | B2C, но не отсылает к AR/3D |

### 5 правил восприятия для AR/3D-бренда B2C

1. **0.5-секундная distinctiveness** — Aperture > Ribbon (последний путается с tech-startup рутиной)
2. **Scalability 16px → billboard** — gradient проваливается на favicon
3. **One-color reproduction** — для штампа, факса, embroidery: gradient = no-go
4. **Cultural fit BY** — консервативно-современный приоритет; rainbow читается «наивно» в B2B контекстах
5. **Genre fit** — AR/3D ↔ камера/диафрагма/линза; ribbon-knot не имеет смысловой связи

### Все 5 вариантов в коде

| Variant prop | Метафора | Когда подходит | Print-safe | Favicon-safe |
|---|---|---|:-:|:-:|
| `aperture` | Diaphragm камеры | B2B / технические pages | ✓ | ✓ |
| `frame` | AR-bracket с dimension | Эмблема для landing AR-features | ✓ | partial |
| `cube` | Isometric 3D куб | Универсально, instant "3D" | ✓ | ✓ |
| **`spark`** ★ | Aperture + 1 coral акцент | **Default везде** | ✓ (2 цвета) | ✓ |
| `monogram` | A+R с negative-space | Favicon, app icon, profile pic | ✓ | ✓ |

### Моя рекомендация: **`spark` для wordmark + `monogram` для favicon/app-icon**

**Why spark:**
- Сохраняет brand DNA aperture (узнаваемость + photography metaphor)
- Один coral акцент = тепло для B2C, но НЕ rainbow-cliché
- Print-safe в 2-color reproduction; в 1-color = чистый charcoal
- Coral #FF6B5B — подходит к BY-аудитории (тёплый, не агрессивный red)

**Why monogram для favicon:**
- На 16px aperture теряет детали — лопасти сливаются
- Monogram читается чисто в любом размере
- Nike-swoosh principle: distinctiveness ≠ obvious; читать «AR» только после beat = memorable

### Логотип — usage rules

| ✅ Можно | ❌ Нельзя |
|---|---|
| На белом / светлом фоне (charcoal fill) | Вращать, наклонять, искажать |
| На тёмном фоне (white fill через `dark` prop) | Делать аутлайн (только filled) |
| Минимальный 24px (favicon-monogram), 40px (full spark) | Менять цвет вне палитры |
| Spacing вокруг = высота "A" в Ardesign | Накладывать тени / glow |

---

## 2. Цветовая палитра

### Primary

| Колор | Hex | Использование |
|---|---|---|
| **Deep Neutral** (logo fill, text) | `#2b2b2b` | Логотип, основной текст, иконки — сильнее figure-ground, премиальнее, мягче чистого чёрного |
| **Living Coral** (logo object, CTA) | `#ff6f61` | Portal-объект (soft-box внутри арки), primary CTA — теплота, оптимизм, «по-человечески» (Pantone 16-1546) |

> **ФИНАЛЬНЫЙ ЗНАК: `portal`** (дефолт в `Logo.tsx`). Дверь/порог (истинная полуокружность) + Living-Coral soft-box «внесён в пространство». Выбран дизайн-панелью (2/3) + Советом (единогласно) + A/B формы объекта (founder pick «B» — нейтрально, не сужает scope, держит 16px). Каноничный плоский знак — `public/logo.svg`; премиум-подача для hero/OG/маркетинга — `public/logo-hero.svg` (НЕ ядро-знак). 3D-рендер логотипом не является ни у одного бренда уровня единорога.
| **iOS Blue** (existing) | `#0071e3` | Active states, links, picker selected |

### Secondary

| Колор | Hex | Когда |
|---|---|---|
| Background light | `#f5f5f7` | Page background |
| Background dark | `#0a0a12` | OG cards, dark mode |
| Text muted | `#6e6e73` | Subtitle, helper |
| Text divider | `#8e8e93` | Метки, лейблы |
| Border subtle | `rgba(0,0,0,.08)` | Дивайдеры |
| Surface elevated | `#ffffff` | Cards, modals |

### Status

| Колор | Hex | Когда |
|---|---|---|
| Success | `#34c759` | Confirmation, AR placed |
| Warning | `#ff9500` | Cookie banner |
| Error | `#ff3b30` | Validation, freeze |

### НЕ использовать

- ❌ Многоцветные gradients (rainbow) — генерик
- ❌ Чистый чёрный `#000` — режет глаз
- ❌ Чистый белый текст на coral — fails WCAG AA

---

## 3. Типографика

### Шрифты (preconnected в `index.html`)

| Роль | Шрифт | Веса |
|---|---|---|
| Headings, logo wordmark | **Outfit** | 300 / 600 / 700 |
| Body text, UI | **Inter** | 400 / 500 / 600 |
| Numbers / data | Inter + `font-variant-numeric: tabular-nums` | 600 |

### Иерархия

```
H1   32px  Outfit 700  letter-spacing -0.02em
H2   24px  Outfit 600  letter-spacing -0.01em
H3   18px  Outfit 500
Body large  17px  Inter 400
Body         15px  Inter 400
Body small   13px  Inter 400
Caption      11px  Inter 500  letter-spacing 0.06em UPPERCASE
```

---

## 4. Brand Voice

### Tone matrix

| Где | Тон | Пример |
|---|---|---|
| Главная | Уверенный, дружелюбный | «Сначала примерь. Потом купи.» |
| Каталог | Спокойный, фактический | «Дверь Verda — 900×2050мм, 320 BYN» |
| AR-просмотр | Минималистичный, action | «Наведите камеру на пол» |
| Onboarding продавца | Поддерживающий, step-by-step | «Загрузите 1 фото — мы сделаем 3D» |
| Юридика | Чёткий, официальный | «ООО «АйСоур», УНП 291943813...» |
| Errors | Понимающий, без шейминга | «Не получилось. Попробуйте ещё раз» |

### Slogans + варианты

| # | Слоган | Использование |
|---|---|---|
| ★ | **«Сначала примерь. Потом купи.»** | Default везде |
| 2 | «Один кадр — твой новый интерьер» | Reels / TikTok |
| 3 | «Видишь до того как платишь» | Финансовая мотивация (B2B SDK) |
| 4 | «Не угадывай — примерь» | A/B test landing |
| 5 | «Фото → 3D → AR → твой выбор» | Объяснение пайплайна |

### Запрещённые формулировки

- ❌ «Уникальный сервис» — не доказуемо
- ❌ «Лучший в Беларуси» — invites comparison
- ❌ «Революция в дизайне» — marketing-speak
- ❌ «Мы решили проблему...» — banal opening
- ❌ Восклицательные знаки в headlines (1 на абзац max)
- ❌ ВСЕ КАПС в headlines (только captions)

### Стиль текста

- На **«вы»** (никогда «Вы» с заглавной — БСУ норм 2024)
- Активные глаголы: «примерь», «выбери», «загрузи»
- Числа цифрами в headlines, словами 1-9 в body
- `20 BYN` (пробел), не `20BYN`

---

## 5. Иконки

- **lucide-react** (уже в deps)
- Размеры: 18px UI, 14px badges, 24px hero
- Stroke 2 (medium), 2.5 (header)
- Цвет — `currentColor`

❌ Не миксовать с heroicons / другими библиотеками (стилевой clash)

---

## 6. Действия после выбора финального variant

1. Обновить `public/logo.svg` под выбранный (1 раз вручную)
2. Через Figma экспортнуть PNG 192 + 512 для PWA `public/icons/`
3. Обновить `public/og-image.svg` со slogan + variant
4. В `Logo.tsx` строка ~125: `variant = "spark"` (default)

---

*Living document. Обновлять при изменении brand identity.*
