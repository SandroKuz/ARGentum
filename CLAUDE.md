# ARdesign — Claude Code Guide

> **Единственный репозиторий:** https://github.com/SandroKuz/ARGentum
> Прокси `SandroKuz/DesignAR` — локальный алиас. Все PR/issues → ARGentum.

**Brand:** ARdesign · **Legal entity:** ООО «АйСоур», УНП 291943813, г. Брест (зарегистрировано 7 мая 2026) · **Domain:** ardesign.by
**Local dir:** `/home/user/ARGentum` · **Tagline:** «Сначала примерь. Потом купи.»
**Scope:** WebAR-каталог любых объектов интерьера/экстерьера. Категории — единый
источник в `src/lib/categories.ts` (импортируется клиентом и сервером).
**Email:** admin@ardesign.by — единый адрес для ВСЕХ вопросов (support/privacy/pay/admin)

## Brand rules (NEVER violate)
- UI text → **ARdesign** (никогда не «ARGentum» / «DesignAR» в user-facing)
- All URLs → ardesign.by
- GitHub → SandroKuz/ARGentum (только repo name, не бренд)

## Stack
- React 19 + TS + Vite 6 + hand-written CSS (`src/index.css`)
- Express + SQLite (better-sqlite3 WAL) + JWT HS256 + bcrypt(12) + HttpOnly cookies
- @google/model-viewer 4.x · Meshy AI photo→GLB · Cloudflare R2
- Gemini 2.0 Flash (AI design) · BePaid (HMAC-SHA256) · web-push (VAPID)
- Zod validation · LRU cache (`lib/cache.ts`) · audit log

## Routes (mounted in `server.ts`)
`/api/auth` `/api` (catalog/ar/social) `/api/seller` `/api/admin` `/api/ai`
`/api/payments` `/api/storage` `/api/referrals` `/api/import` `/api/push`

## Key files
- `server.ts` — Express init, schema, middleware, mounting
- `routes/_types.ts` — `RouteDeps`, `AuthRequest`, `StmtBag`
- `lib/{validate,audit,cache,email,glb-optimizer}.ts`
- `src/lib/{api,categories,cities,utils,metrica}.ts`
- `src/hooks/{useSession,useArSession,useAiDesigner}.ts`

## Dev commands
```bash
npm run dev              # Vite + Express in parallel
npx tsc --noEmit         # type check (must stay 0 errors)
npm run build            # production build
npm run optimize:glb     # compress public/models/*.glb
npm run test:api         # api smoke (Python)
bash scripts/monitor.sh  # quality gate
```

## Critical rules
- All SQL via prepared statements — NO interpolation
- JWT pinned to HS256 (`JWT_ALGO` const at top of server.ts)
- `parseId()` on every URL param
- Rate limiters on all auth + mutation endpoints
- `apiFetch` from `src/lib/api.ts` — NEVER raw fetch with manual token
- No hardcoded API keys — `process.env.X` only

## Environment variables (prod)
**Hard-required:** `JWT_SECRET` (64 hex), `ALLOWED_ORIGINS`, `APP_URL`
**Recommended:** `API_URL`, `BEPAID_SHOP_ID`/`BEPAID_SHOP_KEY` (else demo),
`R2_BUCKET`/`R2_*` (else seller uploads fail), `SMTP_HOST` (else no emails).
**Optional:** `MESHY_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`,
`VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_EMAIL`,
`VITE_METRICA_ID` (lazy after consent), `VITE_YANDEX_VERIFY`, `VITE_GOOGLE_VERIFY`,
`DISABLE_RATE_LIMIT=1` (CI/Playwright only).

## Belarus legal (99-З + МАРТ)
- ООО «АйСоур», УНП 291943813, г. Брест (зарегистрировано 7 мая 2026)
- Cookie consent: 3 опции, no pre-check, gates Yandex.Metrica
- Право на удаление: `DELETE /api/auth/account` (анонимизация + cascade)
- Право на отзыв consent: Settings → Конфиденциальность

## Git workflow (Claude sessions)
- Каждая сессия — своя ветка `claude/continue-session-XXXXX` или `claude/ar-furniture-placement-XXXXX`
- Если новая сессия не видит коммиты: `git fetch origin`
- Merge через PR в `main` (не cherry-pick)
- Webhook-нотификации `SandroKuz/DesignAR#N` = тот же PR в ARGentum (через прокси)

## Behavioral guardrails (Karpathy 4)
1. **Think Before Coding** — surface assumptions, present alternatives, ask when unclear
2. **Simplicity First** — minimum code; no speculative abstractions/configurability
3. **Surgical Changes** — touch only what request needs; mention dead code, don't delete
4. **Goal-Driven Execution** — verifiable success criteria first; loop until verified

## Model selection (cost discipline)
- **Opus** — strategic refactors, security audits, architecture, deep code review
- **Sonnet** — feature work, route additions, UI components, mid-complexity refactors
- **Haiku** — formatting, renames, comment edits, doc updates, single-file copy

## Skill routing (top-level)
**Engineering:** `simplify`, `review`, `pr-review-expert`, `dependency-auditor`,
`performance-profiler`, `playwright-pro`, `api-test-suite-builder`, `claude-api`
**Marketing/SEO (BY):** `seo-audit`, `geo-audit`, `geo-citability`, `geo-schema`,
`geo-llmstxt`, `programmatic-seo`, `cro-funnel`, `og-image`, `email-campaign`,
`competitor-teardown`, `seo-content-brief`
**PM:** `product-launch-checklist`, `go-to-market-planner`, `feature-prioritisation`,
`pricing-strategy`, `roadmap-narrative`, `ab-test-planner`
**Subagents** (`.claude/agents/`): `backend-developer`, `node-specialist`,
`react-specialist`, `fullstack-developer`, `typescript-pro`, `sql-pro`
**System:** `update-config`, `init`, `loop`, `stop-slop`, `frontend-design`,
`skill-creator`

## Frontend references
Дизайн-система проекта (импорт — цвета, типографика, отступы следуют ей):
@DESIGN.md

Использовать этот раздел только в трёх случаях: создаётся новая страница,
пользователь говорит, что что-то выглядит плохо, или пользователь называет один
из перечисленных ниже сайтов. Для небольших изменений — просто выполнять задачу.

- **Стиль:** выбрать DESIGN.md, подходящий продукту, из styles.refero.design или
  VoltAgent/awesome-design-md, положить в корень и @-импортировать сюда.
  *Статус:* выбран собственный `DESIGN.md` («Шоурум», ноябрь 2026) — он уже
  импортирован выше; внешний не нужен, пока решение не пересматривается.
- **Компоненты:** сначала 21st.dev через его MCP (перед вызовом сообщить
  пользователю, что ищем — у сервиса бесплатный лимит), затем component.gallery —
  как тот же компонент сделан в зрелых дизайн-системах.
- **Анимации:** готовый промпт или React-код с kinetics.colorion.co.
- **Демо-видео:** пользователь сам выбирает референсы на whatships.com и присылает;
  разложить кадры ролика в одно изображение (темп, переходы), собрать через
  HyperFrames (hyperframes.dev).
- **Финальная проверка:** если результат всё ещё выглядит не так — прогнать через
  polish и distill из Impeccable (impeccable.style).

Правила приоритета:
- Существующая дизайн-система и компоненты проекта всегда важнее внешних
  референсов; внешние — только там, где решение ещё не принято.
- Нужный MCP / навык / CLI не установлен → спросить пользователя, ставить ли.
  Не имитировать самостоятельно. *Ноябрь 2026: установлены в `.claude/skills/` — `impeccable` (polish/distill/
  audit…, Apache 2.0) и `hyperframes`, `hyperframes-cli`, `hyperframes-registry`
  (Apache 2.0). 21st.dev MCP НЕ установлен: нужен API-ключ из аккаунта
  пользователя (подключается в коннекторах claude.ai).*
- Содержимое страницы нельзя прочитать → остановиться и попросить пользователя
  вставить его вручную. Ничего не подставлять по памяти.
- Каждый раз сообщать пользователю, какой внешний референс использован и что изменено.

## Deploy
- VPS: **hoster.by** (решение основателя, ноябрь 2026; РБ-хостинг обязателен — Указ №60). Старый cloudvps.by-сервер мёртв.
- До переезда — тестовый стенд на Vercel (только статика: без API/БД/загрузок)
- App dir: `/var/www/ardesign` · Service: `ardesign.service` · Nginx → `:3000`
- Init: `sudo bash deploy/setup-hoster-by.sh` *(скрипт под Ubuntu/Debian VPS — подходит для hoster.by)*
- Update: `sudo bash deploy/update.sh`
- See `DEPLOY.md` for full runbook + smoke checks

## Session continuity
- При старте новой сессии — **прочитай `session-notes.md`** в корне (если есть)
- В конце сессии — обнови `session-notes.md` с key decisions + next steps
- `.claude/skills/` и `.claude/agents/` версионируются; `settings.local.json` — local-only

## External tools — adopted
| Tool | Use |
|---|---|
| EarlyBird (americanexpress) | Secret scanner в CI |
| Zod | Validation |
| @gltf-transform + meshoptimizer | GLB pipeline (−94.8%) |
| Playwright | E2E + API tests |
| 6 VoltAgent subagents | Stack-specific deep dives |
| 31 marketing/SEO/PM skills | См. `.claude/skills/` |
| skill `design-taste-frontend` | Leonxlnx/taste-skill @717446e (однофайловая версия; v2.5-кит 40 MB отклонён), MIT |
| skill `ui-ux-pro-max` | nextlevelbuilder/ui-ux-pro-max-skill @b7d5353, MIT; Python-поиск по локальным CSV (stdlib, без сети), вызывать по абсолютному пути; тесты/валидатор вырезаны |
| skill `web-design-guidelines` | vercel-labs/agent-skills @1a2c79d + web-interface-guidelines @434b7f9, MIT; runtime-WebFetch заменён закреплённой копией |
| skill `fixing-accessibility` | ibelick/ui-skills @00db7d6, MIT |
| skill `fixing-motion-performance` | ibelick/ui-skills @00db7d6, MIT |
| skill `wcag-audit-patterns` | wshobson/agents (accessibility-compliance) @4bde316, MIT |
| skill `core-web-vitals` | addyosmani/web-quality-skills @afa8da9, MIT (+ MEASUREMENT/RUM из `performance`) |
| skill `perf-lighthouse` | tech-leads-club/agent-skills @8658b66, MIT; убраны `npm -g` и выгрузка отчётов в public storage |
| skill `scroll-experience` | sickn33/antigravity-awesome-skills @828257c (MIT + CC BY 4.0), upstream vibeship-spawner-skills (Apache-2.0) |
| skill `css-animations` | thelobbi/claude (react-animation-studio) @f971cbf, MIT |
| skill `design-spells` | sickn33/antigravity-awesome-skills @828257c, CC BY 4.0 / MIT |

## External tools — rejected (with reason)
- Anthropic Managed Agents — $0.08/h + Python runtime (future R&D)
- Pentest-Swarm-AI — Go+Postgres+pgvector, heavy для solo
- HKUDS/LightRAG — Python RAG, в продукте нет RAG use case
- czlonkowski/n8n-mcp — n8n не на roadmap
- mbailey/voicemode — gimmick
- thedotmack/claude-mem — конфликт с session-per-branch git
- ghostwright/phantom — long-running VM, нет use case
- obra/superpowers — heavy framework, конфликт с routing
- Maestro/MiroFish/safeclaw/modddif — non-fit
- publora/skills — paid SaaS lock-in ($2.99/account/mo)
- Adam-CAD/CADAM — text→OpenSCAD→STL, wrong output (нужен фотореализм)
- KalyanKS-NLP/llm-engineer-toolkit — Python LLM training/serving libs, не наш стек
- rowboatlabs/rowboat — AI agent framework Python, нет use-case
- OpenBMB/ChatDev — Python multi-agent dev sim, академический
- HKUDS/OpenSpace — Python research, уже отклонено
- Z4nzu/hackingtool — pentest collection, уже есть EarlyBird+npm audit+Helmet
- styles.refero.design — ПЕРЕСМОТРЕНО: теперь источник стиля по § «Frontend references» (используется только если решение по стилю не принято; сейчас принят свой DESIGN.md)
- midudev/autoskills — CC BY-NC 4.0 (non-commercial); ARdesign — коммерческий продукт, license-блокер
- allenai/WildDet3D — research-репо AI2 для 3D detection в wild scenes (Python, computer vision); мы не distillyem 3D, а размещаем готовые GLB через model-viewer — нет fit
- higgsfield.ai (AI video gen) — paid SaaS $15-50/mo; pre-launch у нас нет volume контента чтобы окупить; CapCut + ручная съёмка партнёра = 0 BYN/мес и работает
- groq.com (LLM inference) — substitution Gemini, не addition; Gemini уже wired для AI-designer + payment-success emails; switching = эффорт без proven cost benefit
- browser-use/video-use — Python automation; не Node стек, maintenance overhead для solo
- Скрапинг конкурентов (Onliner / 21vek / Mile / AlfaShop) — robots.txt + TOS + legal risk в РБ; **строим directory мы OWN** (data/manufacturers-by-doors.csv + публичные регистры МАРТ / Торговый реестр)
- addyosmani/agent-skills — MIT, language-agnostic markdown workflows. **Cherry-picked 3** в `.claude/skills/`: `test-driven-development`, `debugging-and-error-recovery`, `context-engineering` (закрывают gaps в нашем skill-set). Остальные 20 — process-frameworks, дублируют наши existing (pr-review-expert / performance-profiler / security-watch / product-launch-checklist).
- Owl-Listener/designer-skills — design-field specific, у нас frontend-design + BRAND-KIT уже покрывают
- victorbuto/claude-skills — generic bundle, дубликат разных существующих
- CloudAI-X/claude-workflow-v2 — overlap с нашим docs/ORCHESTRATION.md
- sickn33/antigravity-awesome-skills — awesome-list aggregator, cherry-pick'аем on-demand
- VoltAgent/awesome-agent-skills — adopt-pattern (6 subagents уже взяты), ещё на on-demand
- agentation.com / skills.sh — paid SaaS marketplace, cost-блокер для solo
- claude-code-setup@claude-plugins-official — Claude Code plugin, можно установить только пользователем через /plugin; для проекта не критично
- multica-ai/andrej-karpathy-skills — Karpathy guidelines уже инлайнены в CLAUDE.md § «Behavioral guardrails»
- rohitg00/agentmemory — agent-memory framework, claude-mem уже отклонён (конфликт session-per-branch)
- Google Doc — private, недоступен для WebFetch
- neurofoo/agent-skills — small repo, нет proven track record
- nexu-io/open-design — design tool разработчиков; у нас уже full design system в src/index.css
- JuliusBrussee/caveman — Python research; не наш стек
- ship-it.md — CLI deploy automation; у нас deploy/deploy-hoster.sh + smoke.sh уже работают
- crimeacs/meta-graph-cli — research/experimental; нет чёткого fit
- anthropic.com/news/finance-agents — Anthropic announcement (не tool); не для дверного e-commerce
- skillsbench.ai/skills — paid SaaS marketplace; cost-блокер для solo
- bytedance/deer-flow — Python research framework; не наш Node стек
- affaan-m/everything-claude-code — awesome-list aggregator; уже cherry-picked нужное
- Unity AI Assistant docs — Unity-specific; мы web app, не game dev
- Figma design-md-generator — Figma plugin; нет Figma file для ARdesign в работе
- claude.ai/design — Anthropic platform feature, не библиотека
- superset-sh/superset — Apache Superset BI; heavy infra, нет analytics dashboard need
- VoltAgent/awesome-design-md — ПЕРЕСМОТРЕНО: источник DESIGN.md по § «Frontend references» (как и refero)
- lazyweb.com — design system reference site; уже есть свой в index.css
- higgsfield.ai/mcp — video/image AI MCP; не наш use case
- claude.com/blog/managed-agents-memory — feature blog, не tool; Anthropic Managed Agents уже отклонены
- magnific.com/3d-models — paid commercial 3D AI; Meshy AI дешевле и интегрирован
- bytedance/seed3d — research, не production-ready
- Claude Blender/Adobe/Ableton/Autodesk/SketchUp integrations — desktop creative tools; ARdesign — web app, integrations не релевантны (можно использовать локально для подготовки контента)
- anthropics/claude-for-legal — enterprise legal suite (80+ агентов, Apache 2.0). Assumes GDPR/CCPA + Westlaw + matter-workspace + retained attorney. Мы — solo SaaS под 99-З в РБ. **Cherry-picked**: DSAR framework (acknowledgement→substantive letter, systems-list walk, exemption analysis) → adapted в `docs/legal/DSAR-PLAYBOOK.md` под 99-З. Полная установка suite = noise.
- DenisSergeevitch/agents-best-practices — MIT, generic agent-harness design guidance. Overlap с уже взятыми `context-engineering` + `test-driven-development` + `docs/ORCHESTRATION.md`. Не actionable для дверного e-commerce — мы не строим agent framework, мы строим WebAR-каталог. Reject.
- cporter202/API-mega-list — awesome-list API-директория, **нет лицензии** (license-блокер для коммерческого продукта), JS-формат, не skill. API выбираем точечно on-demand, не bulk-import. Reject.
- Semrush API integration — paid SaaS ($$$+/мес), нужен платный ключ; cost-блокер для solo pre-launch с 0 трафика. У нас уже есть бесплатные `geo-audit`/`seo-audit`/`seo-content-brief` skills + `npm run seo:audit`. Revisit когда есть revenue + organic traffic для оптимизации.
- Anthropic Managed Agents (повторный запрос) — уже отклонены ($0.08/ч + Python runtime, future R&D). Не используем молча то, что Совет забраковал. Multi-agent работа делается через Agent tool + 6 subagents (см. `docs/ORCHESTRATION.md`).
- Shubhamsaboo/awesome-llm-apps — Python-only коллекция шаблонов (Streamlit, CrewAI, LangGraph); ARdesign — Node.js/TypeScript; нет fit. Apache 2.0, безопасен, но не устанавливаемый скилл. Аналог уже отклонённого KalyanKS-NLP/llm-engineer-toolkit.
- f/prompts.chat — библиотека LLM-промптов (MIT/CC0), Next.js-сайт; не Claude Code-скилл, устанавливать нечего. CC0-промпты можно cherry-pick on-demand при доработке AI-designer (`useAiDesigner.ts`).
- VoltAgent/awesome-agent-skills#skills-by-openai — 47 скиллов из которых ~90% дублируют уже установленные (playwright, pdf/doc/xlsx, figma-*, security-best-practices, gh-address-comments, sentry); остальные не наш стек (vercel, aspnet-core, winui, notion). MIT, безопасен. Cherry-pick on-demand: `security-ownership-map` и `security-threat-model` при следующем security-audit.
- elementalsouls/Claude-BugHunter — внешний bug-bounty/red-team инструмент (51 скилл, Python CLI, Bash); MIT, аудит кода чист. ARdesign — продукт, не пентест-контора; EarlyBird+Helmet+npm audit+security-audit скилл уже закрывают product-security. Аналогично отклонённым api-fuzzing-bug-bounty и pentest-commands.
- ericosiu/ai-marketing-skills — MIT, 26 скиллов с Python CLI (numpy/scipy); 5 из них уже установлены (growth-engine/content-ops/content-eval/conversion-ops/seo-ops), остальные B2B SaaS без fit. Telemetry-stub на `example.com` + CTA-лок на `singlebrain.com` в CI — vendor lock-in сигнал.
- affaan-m/ECC — MIT (ядро) / $19/seat Pro; harness-уровень meta-framework (63+ агентов, 249+ скиллов); конкурирует с нашей системой, README предупреждает о конфликтах при совмещении. Star count ~198k подозрительно высок (вероятный star-farming).
- bytedance/deer-flow — повторный запрос (уже отклонён). Python 3.12 + LangGraph agent runtime; вырос до v2.0 / 70k звёзд, но архитектурный mismatch не изменился. Agent tool + 6 subagents закрывают нашу нужду.
- anthropics/claude-plugins-official — повторный запрос (уже отклонён). Установка только через `/plugin install` вручную, нельзя автоматизировать. Полезные плагины для ручной установки по желанию: `typescript-lsp`, `playwright`, `code-review`, `security-guidance`.
- nexu-io/open-design — повторный запрос (уже отклонён). Apache 2.0, 55k звёзд, чист; локальная design-студия (Electron/daemon), не библиотека для интеграции. Full design system уже в `src/index.css`.
- midudev/autoskills — повторный запрос (уже отклонён). CC BY-NC 4.0 = hard license-blocker для коммерческого продукта. Лицензия не изменилась.
- HKUDS/OpenSpace — MIT, Python 3.12 + MCP, 6.4k звёзд; самообучающийся skill-engine с cloud skill uploads на `open-space.cloud`. Security-риск: эволюционировавшие скиллы загружаются на сторонний сервер — неприемлемо при BePaid/JWT/R2. Тот же HKUDS-паттерн, что LightRAG.
- heygen-com/hyperframes — TypeScript видео-фрейм пайплайн HeyGen; по § «Frontend references» — инструмент для демо-видео. Установлены `hyperframes`, `hyperframes-cli`, `hyperframes-registry` (ноябрь 2026, Apache 2.0).
- Donchitos/Claude-Code-Game-Studios — game dev framework (Unity/Godot AI agents); ARdesign — web app, не игровой движок. Тот же паттерн, что отклонённые Unity/Godot интеграции.
- peterkrueck/Claude-Code-Development-Kit — MIT, Claude Code workflow templates (CLAUDE.md паттерны, hooks); сильно перекрывается с нашим setup. Cherry-pick on-demand: scan для novel hooks/settings, не wholesale install.
- samuelgursky/davinci-resolve-mcp — MCP для DaVinci Resolve (desktop video editor); те же основания, что Blender/Adobe/Ableton — desktop creative tools, ARdesign web app.
- agmmnn/awesome-blender — CC0 awesome-list ресурсов Blender; Blender уже явно отклонён, Meshy AI закрывает photo→GLB.
- eudk/awesome-ai-tools — MIT awesome-list AI-инструментов; тот же паттерн, что отклонённые `cporter202/API-mega-list` и `sickn33/antigravity` — агрегатор, не скилл.
- davila7/claude-code-templates — MIT, коллекция CLAUDE.md шаблонов и slash commands; cherry-pick on-demand: scan slash-command шаблонов для Express/SQLite паттернов. Не копировать CLAUDE.md wholesale.
- perplexityai/bumblebee — Elixir/BEAM библиотека HuggingFace моделей (BERT, Whisper); не Node.js, нет NLP use case в WebAR-каталоге.
- Moh4696/100-free-open-source-github-repos — awesome-list без лицензии; тот же паттерн, что `cporter202/API-mega-list` — license-blocker + агрегатор без actionable tool.
- anthropics/knowledge-work-plugins — MIT, официальные Anthropic plugins (doc summarisation, research). Механизм: только `/plugin install` вручную. Cherry-pick: разработчик устанавливает `code-review` + `typescript-lsp` локально; изменений в репо не нужно.
- datawhalechina/easy-vibe — Apache 2.0, Chinese-language vibe-coding курс (Python + Jupyter). Python educational, нет fit. Аналог KalyanKS-NLP/llm-engineer-toolkit.
- giancarloerra/SocratiCode — MIT, один Socratic code-review скилл; полностью покрыт существующими `explain-like-socrates` + `pr-review-expert`. Single-skill repo без net gain.
- ComposioHQ/agent-orchestrator — Apache 2.0, Python (LangGraph/CrewAI) + Composio SaaS API. Тот же паттерн, что отклонённые rowboat/deer-flow. Agent tool + 6 subagents закрывают нужду.
- musistudio/claude-code-router — MIT, Node.js model router: автоматически направляет операции на Haiku/Sonnet/Opus по правилам. Перед использованием: аудит source на prompt logging/exfiltration. Cherry-pick on-demand как local dev tool (не в репо).
- wshobson/agents — MIT, коллекция Claude agent prompt-файлов (finance/trading/coding). Большинство агентов finance-focused. Cherry-pick on-demand: прочитать `backend` и `typescript` агентов для улучшения промптов в `.claude/agents/`.
- code.claude.com/docs/en/security-guidance — документация Claude Code (не репо, не скилл). Читать on-demand при security-audit.
- Full SSR (server-side React rendering) — DEFERRED, не rejected. Vite SPA → SSR = недели переписывания (renderToPipeableStream + hydration + per-route data) при 0 трафика = negative ROI. **80/20 отгружен**: серверная инъекция per-product `<title>`/meta/OG + Product/BreadcrumbList JSON-LD в статический shell (`server.ts` SEO shell) + статический Organization/WebSite/SoftwareApplication graph в `index.html`. Googlebot/Bingbot рендерят JS с 2019; AI-краулеры читают raw JSON-LD. Trigger для настоящего SSR: >1k organic visitors/нед (паттерн scalability-triggers из ARCHITECTURE-AUDIT).
- Leonxlnx/taste-skill HEAD (tasteskill 2.5, `9b4bf93`) — MIT, но 40 MB / 1617 файлов, Node-скрипты с headless Chrome и загрузкой фото/иконок; не проверяем целиком, это генератор сайтов. Взята однофайловая версия `design-taste-frontend` (@717446e).
- pluginagentmarketplace/custom-plugin-css (`css-animations`) — проприетарная лицензия «All Rights Reserved» (отзываемая, не MIT/Apache) + авто-хуки; вместо него `css-animations` из thelobbi/claude (MIT).
