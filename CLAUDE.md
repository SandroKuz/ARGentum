# ARdesign — Claude Code Guide

**Brand:** ARdesign (бренд / логотип / UI)
**Domain:** ardesign.by (домен, все URL)
**GitHub repo:** ARGentum (SandroKuz/ARGentum — только для GitHub)
**Local dir:** /home/user/DesignAR (путь файловой системы — не название проекта!)
**Tagline:** "Примерь интерьер до покупки"
**Prod URL:** https://ardesign.by
**Emails:** admin@ardesign.by | privacy@ardesign.by | support@ardesign.by | pay@ardesign.by

## CRITICAL: Branding rules (NEVER violate)
- **Brand/UI:** ARdesign (заголовки, MetaTags, кнопки, письма, логотип)
- **Domain:** ardesign.by (все URL, ссылки, конфиги)
- **GitHub:** SandroKuz/ARGentum (только repo name — не бренд!)
- **Local dir:** /home/user/DesignAR (filesystem only, не название проекта)
- НИКОГДА не писать: "argentum.by", "ARGentum" как бренд в UI, "DesignAR" в user-facing тексте
- .env.example / deploy scripts → ardesign.by, service name = ardesign
- Правило: если это видит пользователь в UI → ARdesign. Если это GitHub URL → ARGentum.

## Stack
- Frontend: React 19 + TypeScript + Vite 6 + Tailwind 4
- Backend: Express.js + SQLite (better-sqlite3, WAL mode)
- AR: @google/model-viewer 4.x (WebAR via WebXR/SceneViewer/QuickLook)
- Auth: JWT HS256 + bcrypt(12) + HttpOnly cookies + session rotation
- 3D pipeline: Meshy AI photo → GLB (30 sec), Cloudflare R2 storage
- AI: Gemini 2.0 Flash (interior design recommendations)
- Payments: BePaid (Belarusian acquiring, HMAC-SHA256 webhook)
- Push: web-push (VAPID), sw.js handles push + notificationclick
- Email: Nodemailer (SMTP_HOST env var, no-op if unset)
- Cache: LRU (lib/cache.ts) — catalogCache + feedCache
- Audit log: lib/audit.ts → audit_log table in SQLite

## Routes registered in server.ts
- /api/auth        → routes/auth.ts      (register, login, me, logout, become-seller, DELETE account)
- /api             → routes/catalog.ts   (products, search, categories)
- /api             → routes/ar.ts        (ar-views, recent activity)
- /api/seller      → routes/seller.ts    (stats, products CRUD, analytics, 3D gen, api-key)
- /api             → routes/social.ts    (reviews, votes, wishlist)
- /api/admin       → routes/admin.ts     (products toggle, stats, audit, cache-stats)
- /api/ai          → routes/ai.ts        (Gemini design recommendations)
- /api/payments    → routes/payments.ts  (BePaid create, webhook)
- /api/storage     → routes/storage.ts   (R2 presign upload)
- /api/referrals   → routes/referrals.ts (referral links)
- /api/import      → routes/import.ts    (URL bulk import + Meshy 3D gen)
- /api/push        → routes/push.ts      (VAPID subscribe/unsubscribe/test)

## Key files
- server.ts           — Express + SQLite + JWT + WS + all middleware
- routes/_types.ts    — RouteDeps interface, all shared types
- lib/email.ts        — sendWelcome, sendSellerNewProduct, sendPlanUpgrade
- lib/audit.ts        — audit() helper → audit_log table
- lib/cache.ts        — LRU cache (catalogCache, feedCache)
- lib/validate.ts     — Zod schemas + validate() middleware
- src/lib/api.ts      — apiFetch + all typed API functions
- src/hooks/useSession.ts    — auth state
- src/hooks/useArSession.ts  — AR session (model-viewer, paywall, credits)
- src/hooks/useAiDesigner.ts — Gemini AI recommendations
- public/sw.js        — Service Worker (cache + push handler)
- public/manifest.webmanifest — PWA manifest (ARdesign branding)

## Dev commands
```bash
npm run dev          # frontend (Vite, port 5173)
npx tsx server.ts    # backend (port 3000)
npx tsc --noEmit     # type check (must stay 0 errors)
npm run build        # production build
bash scripts/monitor.sh  # quality gate
```

## Database tables (SQLite)
users, products, manufacturers, ar_views, reviews, sessions,
referral_links, audit_log, push_subscriptions, wishlist,
ab_impressions, product_votes

## User roles: user → seller (self-upgrade) → admin

## Plans: free (3 AR credits) → pro (unlimited, 30 days, 20 BYN via BePaid)

## Critical rules
- All SQL via prepared statements only — NO string interpolation
- JWT algorithm PINNED to HS256 (JWT_ALGO const at top of server.ts)
- `parseId()` on every URL param before DB query
- Rate limiters on all auth + mutation endpoints
- `isProd` declared at top level (not inside startServer)
- `apiFetch` from `src/lib/api.ts` — NEVER raw fetch with manual token
- Never hardcode API keys — always process.env.XXX
- Domain in frontend URLs: ardesign.by
- Emails in code: @ardesign.by domain
- Brand in UI text: ARdesign (NOT ARGentum)

## Environment variables
```
JWT_SECRET          — 64 char hex (required in prod)
PORT                — default 3000
NODE_ENV            — development | production
APP_URL             — https://ardesign.by
GEMINI_API_KEY      — Google Gemini 2.0 Flash
MESHY_API_KEY       — Meshy AI photo→GLB
BEPAID_SHOP_ID      — BePaid merchant ID
BEPAID_SHOP_KEY     — BePaid HMAC key
R2_ACCOUNT_ID       — Cloudflare R2
R2_ACCESS_KEY_ID    — Cloudflare R2
R2_SECRET_ACCESS_KEY — Cloudflare R2
R2_BUCKET           — ardesign-models
R2_PUBLIC_URL       — https://pub-xxx.r2.dev
VAPID_PUBLIC_KEY    — Web Push public key
VAPID_PRIVATE_KEY   — Web Push private key
VAPID_EMAIL         — mailto:admin@ardesign.by
SMTP_HOST           — SMTP server (optional, email no-ops if unset)
SMTP_PORT           — default 587
SMTP_USER / SMTP_PASS / SMTP_FROM
```

## Deploy
- Server: hoster.by (VPS, законодательство РБ — сервер в РБ обязателен)
- User: ardesign@ardesign.by
- App dir: /var/www/ardesign
- Systemd service: ardesign.service
- Nginx: sites-available/ardesign → proxy to :3000
- Script: bash deploy/deploy-hoster.sh
- Setup (first time): sudo bash deploy/setup-hoster-by.sh

## Security notes (last audit: 2026-04)
- CSP via Helmet — `wasm-unsafe-eval` required for model-viewer
- Consent checkbox required on registration (Law RB 99-Z, ст. 5)
- API keys served via `/api/seller/api-key` — never hardcoded in frontend
- `npm audit` → 0 vulnerabilities
- VAPID default dev keys in routes/push.ts — override in prod via env vars
- BePaid webhook: HMAC-SHA256 verification before processing

## Active git branch
claude/ar-furniture-placement-jGnxo

## Skill routing

When the user's request matches an available skill, ALWAYS invoke it using the Skill
tool as your FIRST action. Do NOT answer directly, do NOT use other tools first.

Key routing rules:
- Product ideas, "is this worth building", brainstorming → invoke office-hours
- Bugs, errors, "why is this broken", 500 errors → invoke investigate
- Ship, deploy, push, create PR → invoke ship
- QA, test the site, find bugs → invoke qa
- Code review, check my diff → invoke review
- Security audit, OWASP, threats → invoke cso
- Update docs after shipping → invoke document-release
- Weekly retro → invoke retro
- Design system, brand → invoke design-consultation
- Visual audit, design polish → invoke design-review
- Architecture review → invoke plan-eng-review
- Code simplification → invoke simplify
- Playwright testing → invoke playwright
- Marketing copy, SEO → invoke ai-marketing
- PM tasks, roadmap, specs → invoke pm-skills
- Presentations, slides → invoke revealjs
- Writing, copywriting → invoke writing-guru
- Visual diagrams → invoke visual-explainer
