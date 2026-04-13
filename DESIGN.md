# ARGentum — Design System

## Brand Identity

**Name:** ARGentum  
**Domain:** ardesign.by  
**Tagline:** "Примерь интерьер до покупки"  
**Sub-tagline:** "Дополненная реальность для вашего дома"  
**Persona:** Premium, modern, trusted Belarusian tech

### Naming rationale
- **AR** → Augmented Reality
- **Gentum** → *Argentum* (лат. серебро) — символ качества, благородства, современных материалов
- Звучит pan-European, легко запоминается, уникально на рынке РБ

---

## Color Palette

```
Primary:     #0a84ff   (Premium Blue — ярче и холоднее Apple Blue, современнее)
Silver:      #8e9ab0   (Argentum Accent — подпись бренда, металлик)
Silver-light:#c8cdd8   (Silver 2 — рамки, разделители)
Surface:     #f4f5f8   (Silver-tinted white — чуть холоднее, premium feel)
Text:        #1a1a2e   (Deep Navy — глубже чем pure black, благороднее)
Text-2:      #6b7280   (Silver Gray — вторичный текст)
Success:     #30d158
Warning:     #ff9f0a
Error:       #ff3b30
Gold:        #d4af37   (PRO tier accent — опционально)
Dark bg:     #0a0a12   (Midnight — премиальный тёмный режим)
Dark surface:#16161f   (Dark card surface)
Dark border: #2a2a38   (Dark mode borders)
```

### AR Signature Gradient (CTA button)
```css
background: linear-gradient(135deg, #0a84ff 0%, #5b5bd6 100%);
/* Blue → Indigo — премиально, технологично */
```

### Silver Gradient (бренд-акцент)
```css
background: linear-gradient(135deg, #8e9ab0 0%, #c8cdd8 50%, #8e9ab0 100%);
/* Metallic shine эффект */
```

---

## Typography

```
Font Stack: -apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif
H1:   36px / 700 / -0.6px tracking / line-height 1.15
H2:   28px / 600 / -0.4px tracking
H3:   20px / 600
Body: 16px / 400 / 1.65 line-height
Small:13px / 400 / 1.5 line-height
Mono: "SF Mono", "Fira Code", monospace
```

### Wordmark
```
"AR"      → font-weight: 200 (ultralight — современно, воздушно)
"Gentum"  → font-weight: 700 (bold — вес и уверенность)
letter-spacing: -0.035em
```

---

## Spacing Scale

4 / 8 / 12 / 16 / 20 / 24 / 32 / 48 / 64 / 96px

---

## Component Tokens

```
--radius-sm:      8px   (кнопки, инпуты)
--radius-md:      12px  (карточки)
--radius-lg:      20px  (модалки, крупные карточки)
--radius-pill:    100px (таги, бэджи)

--shadow-sm:  0 1px 4px rgba(10,10,18,0.06)
--shadow-md:  0 2px 16px rgba(10,10,18,0.10)
--shadow-lg:  0 8px 48px rgba(10,10,18,0.18)
--shadow-ar:  0 4px 32px rgba(10,132,255,0.25)   (синяя тень для AR кнопки)

--transition: 0.2s cubic-bezier(0.4, 0, 0.2, 1)
--transition-spring: 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)
```

---

## Key Components

### Button — Primary
```css
.btn-primary {
  background: linear-gradient(135deg, #0a84ff, #5b5bd6);
  color: #fff;
  border-radius: 8px;
  padding: 11px 22px;
  font-weight: 600;
  box-shadow: 0 2px 12px rgba(10,132,255,0.30);
  transition: 0.2s cubic-bezier(0.4,0,0.2,1);
}
.btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 20px rgba(10,132,255,0.40); }
```

### Button — Secondary
```css
.btn-secondary {
  background: transparent;
  border: 1.5px solid #c8cdd8;
  border-radius: 8px;
  color: #1a1a2e;
}
```

### Cards
```
Background: #ffffff (light) / #16161f (dark)
Border: 1px solid #e8eaf0 (light) / #2a2a38 (dark)
Radius: 12px
Shadow: 0 2px 16px rgba(10,10,18,0.08)
Hover: translateY(-3px) + shadow-lg + border-color: #8e9ab0
Transition: spring (0.35s)
```

### AR Button (signature CTA)
```css
.ar-cta-btn {
  background: linear-gradient(135deg, #0a84ff, #5b5bd6);
  box-shadow: 0 4px 32px rgba(10,132,255,0.35);
  border-radius: 100px;
  padding: 14px 28px;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.01em;
}
```

### Silver Accent Elements
```css
.argentum-badge {
  background: linear-gradient(135deg, #8e9ab0, #c8cdd8);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  font-weight: 700;
}
```

---

## Logo

**Icon:** Camera-aperture vortex (8 лепестков) с серебряным градиентом
- Leading edge: `#b8b8c0` (silver)
- Body: `#505060` (dark silver)
- Trailing: `#0a0a12` (midnight)
- Это идеально передаёт "argentum" (серебро) без лишних слов

**Wordmark:** `AR` (weight 200) + `Gentum` (weight 700), цвет контекстный

---

## Voice & Tone

- **Язык:** Русский (основной), Белорусский (опционально), EN (для API/B2B)
- **Стиль:** Уверенный, лаконичный, экспертный — без воды
- **CTA:** Активные глаголы с пользой: "Примерь", "Посмотри у себя", "Выбери"
- **Тон для B2C:** Дружелюбный, вдохновляющий
- **Тон для B2B:** Профессиональный, с цифрами и ROI

---

## Page Templates

1. **Home** — Hero с AR демо + Pain-points + Pipeline + Отзывы + CTA
2. **Model/Product** — 3D viewer full-height + specs + reviews + AR button always visible
3. **Catalog** — Grid 2-3 col + фильтры + сравнение
4. **Auth** — Centered card, минималистично, с consent checkbox
5. **Seller Dashboard** — Data-heavy, таблицы, графики, Meshy AI pipeline
6. **Landing API** — B2B, для разработчиков

---

## AR UX Principles

- AR кнопка всегда видна, никогда не скрыта за скроллом
- One-tap до AR (без модалок перед запуском)
- Quota показывается только когда нужно (не при первой загрузке)
- Success state = confetti + share CTA
- Тёмный overlay во время AR для фокуса

---

## Motion Design

```
Элементы появляются: fade-in + translateY(12px) → 0, duration 0.4s, stagger 0.08s
Карточки hover: spring (translateY -3px), shadow expand
AR кнопка пульс: scale 1 → 1.04 → 1, 2s loop
Loader: silver shimmer (argentum gradient анимация)
```

---

## Dark Mode

Автоматически через `prefers-color-scheme: dark` + ручной toggle.

```
bg:       #0a0a12  (midnight)
surface:  #16161f
border:   #2a2a38
text:     #f0f0f8
text-2:   #8e9ab0 (silver — читаемо и on-brand)
primary:  #3b9eff (чуть ярче в dark mode)
```

---

## Accessibility

- Contrast ratio ≥ 4.5:1 на всём тексте
- Focus rings на всех интерактивных элементах (outline: 2px solid #0a84ff)
- Alt на всех изображениях товаров
- `prefers-reduced-motion`: убирать анимации, оставлять transitions ≤ 0.1s
- ARIA labels на AR viewer и 3D canvas

---

## Brand Assets (TODO)

- [ ] OG Image: тёмный фон #0a0a12 + 3D дверь + wordmark ARGentum
- [ ] Favicon: vortex icon 32×32 на тёмном фоне
- [ ] App Icons: 192×192, 512×512 (PWA)
- [ ] Social preview card (1200×630)
