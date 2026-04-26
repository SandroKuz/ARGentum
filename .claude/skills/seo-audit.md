---
name: "seo-audit"
description: "Use when the user asks about SEO health, JSON-LD structured data, OG tags, sitemap, robots.txt, canonical URLs, Core Web Vitals, or Google Shopping / Rich Results readiness. Project-specific to ARdesign (WebAR doors e-commerce, ardesign.by, ru-BY)."
---

# SEO Audit (ARdesign)

**Tier:** POWERFUL
**Category:** Marketing / Growth
**Stack:** React 19 SPA + Vite, served from Express + Cloudflare CDN

## When to use
- Pre-launch SEO sanity check
- Adding JSON-LD to a new page type (Product, Article, FAQ, BreadcrumbList)
- Diagnosing why a page isn't appearing in Google
- Auditing OG/Twitter previews
- Verifying canonical URLs across SPA routes

## Workflow

1. **Crawl readiness**
   - `public/robots.txt` exists, allows `/`, points to `/sitemap.xml`
   - `public/sitemap.xml` regenerated on build (script in `scripts/`)
   - Server returns `200` + `Content-Type: text/html` for every SPA route
   - 404 page returns real 404 status, not 200

2. **MetaTags coverage** (`src/components/MetaTags.tsx`)
   - Every page in `src/App.tsx` routing has `<MetaTags>` with unique title + description
   - Image dimensions: 1200×630 OG, ≤8 MB
   - Canonical URL points to `https://ardesign.by/...`, not localhost
   - `og:locale` = `ru_BY`

3. **JSON-LD structured data**
   - `HomePage`: Organization + WebSite (with SearchAction)
   - `ModelPage`: Product + Offer (priceCurrency BYN, availability, sku, additionalProperty for dimensions)
   - `CategoryPage`: ItemList of Product
   - `BlogPost`: Article + author (when blog ships)
   - Test with [Rich Results Test](https://search.google.com/test/rich-results)

4. **Performance / Core Web Vitals**
   - LCP <2.5s (model-viewer 990 KB chunk loaded only on `/model/:id`)
   - CLS <0.1 (reserve thumbnail height with `aspect-ratio` CSS)
   - INP <200ms (avoid heavy state updates on AR start)
   - Run `npx unlighthouse --site https://ardesign.by` periodically

5. **Russian/Belarusian SEO specifics**
   - `lang="ru"` on `<html>` (not `ru-BY` — Yandex prefers `ru`)
   - hreflang `ru` + `ru-by` if Russian-language site for RB
   - Yandex Webmaster: submit sitemap, verify ownership
   - Google Search Console: same
   - Meta keywords NOT used (deprecated)

## Quick commands

```bash
# Verify all pages have MetaTags
grep -L "MetaTags" src/pages/*.tsx

# Find pages missing JSON-LD
grep -L "jsonLd" src/pages/*.tsx

# Check for hardcoded localhost/dev URLs
grep -rn "localhost\|127.0.0.1\|http://" src/ --include="*.tsx" | grep -v "test\|spec"
```

## Anti-patterns to flag
- `<title>` set in `index.html` only — must be set per-route via MetaTags
- JSON-LD with placeholder data (`example.com`, `Test Product`)
- Same OG image for every page (kill engagement)
- Missing canonical → duplicate content penalty
- robots.txt blocking `/api/*` is wrong — it's already not crawlable; just make sure it doesn't block `/assets/*` (CSS/JS need to be readable for Google to render the SPA)

## Output
Report with: missing tags, pages without JSON-LD, broken canonicals, OG image size violations, prioritized list of fixes (S/M/L effort, high/med/low impact).
