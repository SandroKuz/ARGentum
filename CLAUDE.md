# ARGentum — Claude Code Guide

> **⚠️ ЕДИНСТВЕННЫЙ РЕАЛЬНЫЙ РЕПОЗИТОРИЙ ПРОЕКТА:**
> **https://github.com/SandroKuz/ARGentum**
>
> НЕ `SandroKuz/DesignAR` — это локальный прокси-алиас в машине Claude Code.
> ВСЕ пуши, PR, issues → идут в **ARGentum**.

**Brand:** ARGentum (AR + Argentum, лат. серебро)
**Domain:** ardesign.by | **GitHub:** **https://github.com/SandroKuz/ARGentum**
**Tagline:** "Примерь интерьер до покупки"

## Git workflow (critical for Claude sessions)
- Прокси `local_proxy/SandroKuz/DesignAR` — это **алиас на реальный репо SandroKuz/ARGentum**. Не менять remote URL.
- Каждая сессия получает свою ветку `claude/ar-furniture-placement-XXXXX`. При смене сессии — старая ветка остаётся на ремоуте.
- Если новая сессия не видит коммиты: `git fetch origin` → работа на ветке предыдущей сессии, не на новой.
- Для merge: открыть PR на GitHub из старой ветки в main (в **ARGentum**, не DesignAR), **не cherry-pick**.
- Webhook-уведомления о CI приходят как `SandroKuz/DesignAR#N` — это **тот же самый** PR в ARGentum, просто через прокси-алиас.

## Stack
- Frontend: React 19 + TypeScript + Vite + Tailwind 4
- Backend: Express.js + SQLite (better-sqlite3)
- AR: @google/model-viewer 4.1 (WebAR, no app install, native meshopt decoder)
- Auth: JWT HS256 + bcrypt(12) + HttpOnly cookies + session rotation
- 3D pipeline: Meshy AI photo → GLB (30 sec) → `npm run optimize:glb`

## Dev commands
```bash
npm run dev          # backend (Express port 3000) + Vite proxy
npx tsc --noEmit     # type check
npm run build        # production build
npm run optimize:glb         # compress public/models/*.glb (meshopt + WebP textures)
npm run optimize:glb:dry     # dry run — shows savings without writing
bash scripts/monitor.sh      # quality gate
```

## GLB compression pipeline
All door models in `public/models/` are compressed with `scripts/optimize-glb.ts`:
- **Dedup + prune** → remove unused vertices/accessories
- **Meshopt** (EXT_meshopt_compression) → ~94% mesh size reduction; supported natively by model-viewer 4+
- **Quantize** → vertex precision reduction
- **WebP textures** at 1024×1024 max

Run `npm run optimize:glb` after adding any new GLB from Meshy AI.
Before: ~32 MB total | After: ~1.6 MB total (**−94.8%**)

## Managed Agents (Anthropic, beta 2026-04)
Architecture: Brain (LLM) + Hands (sandboxed tool execution) + Session (persistent event log).
**Decision for ARGentum:** NOT integrating into the product runtime now.
- Rationale: adds $0.08/hour session cost + Python runtime overhead. Our backend is Express+SQLite.
- Use cases where it makes sense for us in future: autonomous SEO content writing agent, nightly
  catalog enrichment (descriptions, tags), async 3D model quality checker.

## Critical rules
- All SQL via prepared statements only — no string interpolation
- JWT algorithm PINNED to HS256 (JWT_ALGO const at top of server.ts)
- `parseId()` on every URL param before DB query
- Rate limiters on all auth + mutation endpoints
- `isProd` declared at top level (not inside startServer)
- `apiFetch` from `src/lib/api.ts` — never raw fetch with manual token

## Security notes (last audit: 2026-04)
- CSP via Helmet — `wasm-unsafe-eval` required for model-viewer
- Consent checkbox required on registration (Law RB 99-З)
- API keys served via `/api/seller/api-key` — never hardcoded in frontend
- `npm audit` → 0 vulnerabilities
- safeclaw (princezuda/safeclaw) evaluated and REJECTED — Python-only personal assistant framework, not applicable to Node.js

## Skill routing

When the user's request matches an available skill, ALWAYS invoke it using the Skill
tool as your FIRST action. Do NOT answer directly, do NOT use other tools first.

Key routing rules:
- Product ideas, "is this worth building", brainstorming → invoke `office-hours`
- Bugs, errors, "why is this broken", 500 errors → invoke `investigate`
- Ship, deploy, push, create PR → invoke `ship`
- QA, test the site, find bugs → invoke `qa`
- Code review, check my diff → invoke `review`
- Security audit, OWASP, threats → invoke `cso`
- Update docs after shipping → invoke `document-release`
- Weekly retro → invoke `retro`
- Design system, brand → invoke `design-consultation`
- Visual audit, design polish → invoke `design-review`
- Architecture review → invoke `plan-eng-review`
- Code simplification → invoke `simplify`
- Performance profiling, bundle analysis → invoke `performance-profiler`
- API tests, Express route coverage → invoke `api-test-suite-builder`
- Playwright e2e tests → invoke `playwright-pro`
- Dependency security scan → invoke `dependency-auditor`
- PR review with security + blast radius → invoke `pr-review-expert`
- Marketing, SEO, CRO → invoke `seo-audit` or `conversion-ops`
- AI/Claude integration → invoke `claude-api`
- Settings, hooks, permissions → invoke `update-config`

## External tools evaluated (2026-04)

| Tool | Decision | Reason |
|------|----------|--------|
| Anthropic Managed Agents | Future R&D | $0.08/hr, Python runtime — not now |
| alirezarezvani/claude-skills | Selectively adopt | 235+ skills; keep: playwright-pro, api-test-suite-builder, pr-review-expert, performance-profiler, dependency-auditor, seo-audit |
| safeclaw (princezuda) | Rejected | Python personal assistant, not Node.js compatible |
| modddif.com | Rejected | 3D artist tool, Meshy AI covers our pipeline |
| MiroFish (666ghj) | Q4 2026 R&D | Multiagent social sim, needs Qwen+Zep, overkill for now |
| Maestro (RunMaestro) | Rejected | Dev orchestrator, <3 team members |
