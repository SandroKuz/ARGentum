# ARGentum — Claude Code Guide

**Brand:** ARGentum (AR + Argentum, лат. серебро)  
**Domain:** ardesign.by | **GitHub:** SandroKuz/ARGentum  
**Tagline:** "Примерь интерьер до покупки"

## Stack
- Frontend: React 19 + TypeScript + Vite + Tailwind 4
- Backend: Express.js + SQLite (better-sqlite3)
- AR: @google/model-viewer (WebAR, no app install)
- Auth: JWT HS256 + bcrypt(12) + HttpOnly cookies + session rotation
- 3D pipeline: Meshy AI photo → GLB (30 sec)

## Dev commands
```bash
npm run dev      # frontend (Vite, port 5173)
npx tsx server.ts  # backend (port 3000)
npx tsc --noEmit   # type check
npm run build      # production build
bash scripts/monitor.sh  # quality gate
```

## Critical rules
- All SQL via prepared statements only — no string interpolation
- JWT algorithm PINNED to HS256 (JWT_ALGO const at top of server.ts)
- `parseId()` on every URL param before DB query
- Rate limiters on all auth + mutation endpoints
- `isProd` declared at top level (not inside startServer)
- `apiFetch` from `src/lib/api.ts` — never raw fetch with manual token

## Security notes (last audit: 2026-04)
- CSP via Helmet — `wasm-unsafe-eval` required for model-viewer
- Consent checkbox required on registration (Law RB 99-Z)
- API keys served via `/api/seller/api-key` — never hardcoded in frontend
- `npm audit` → 0 vulnerabilities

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
