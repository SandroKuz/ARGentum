# ARdesign.by Design System

## Brand Identity
**Name:** ARdesign.by  
**Tagline:** "Примерь дверь до покупки"  
**Persona:** Trusted, modern, Belarusian tech

## Color Palette
```
Primary:     #0071e3  (Apple Blue — trust, tech)
Surface:     #ffffff / #f5f5f7
Text:        #1d1d1f / #6e6e73
Success:     #34c759
Warning:     #ff9f0a
Error:       #ff3b30
Dark mode:   #000000 / #1c1c1e / #2c2c2e
```

## Typography
```
Font: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
H1:   32px / 700 / -0.5px tracking
H2:   24px / 600
Body: 16px / 400 / 1.6 line-height
Small:13px / 400
```

## Spacing Scale
4 / 8 / 12 / 16 / 20 / 24 / 32 / 48 / 64px

## Component Tokens
```
border-radius: 12px (cards), 8px (buttons), 100px (pills)
shadow-card:   0 2px 12px rgba(0,0,0,0.08)
shadow-modal:  0 8px 40px rgba(0,0,0,0.16)
transition:    0.2s ease
```

## Key Components

### Button
```css
.btn-primary { background: #0071e3; color: #fff; border-radius: 8px; padding: 10px 20px; font-weight: 600; }
.btn-secondary { background: transparent; border: 1.5px solid #d2d2d7; border-radius: 8px; }
```

### Cards
- White background, 12px radius, subtle shadow
- Hover: translateY(-2px) + stronger shadow

### AR Button (signature)
```css
.ar-cta-btn { background: linear-gradient(135deg, #0071e3, #0051a2); }
```

## Voice & Tone
- Русский язык (основной)
- Дружелюбный, экспертный, без лишних слов
- CTA: активные глаголы ("Примерь", "Посмотри", "Выбери")

## Page Templates
1. **Home** — Hero AR demo + catalog preview + social proof
2. **Model** — 3D viewer full-height + specs + reviews
3. **Catalog** — Grid 2-3 col + filters + compare bar
4. **Auth** — Centered card, Apple-style minimal

## AR UX Principles
- AR button always visible, never hidden behind scroll
- One-tap to AR (no modals pre-AR)
- Quota shown only when needed (not on first load)
- Success state = confetti + share CTA

## Accessibility
- Contrast ratio ≥ 4.5:1 on all text
- Focus rings on all interactive elements
- Alt text on all product images
- `prefers-reduced-motion` support
