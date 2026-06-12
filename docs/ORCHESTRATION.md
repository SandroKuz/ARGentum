# ARdesign — Multi-Agent Orchestration Playbook

> Как параллельно использовать наши **6 subagents + 39 skills** для реальных production-задач.
> Без гипербол: честный разбор что у нас уже работает, что — buzzword, что — на горизонте.

---

## Честный разбор «dreaming / outcomes / multi-agent»

### «Dreaming» — что это на самом деле

В Anthropic API **нет фичи с таким именем** (cutoff Jan 2026). Что РЕАЛЬНО под этим может пониматься:

| Если ты имел в виду... | То это |
|---|---|
| Extended thinking (Claude 3.7+) | Уже включено в Opus 4.7 — модель думает дольше перед ответом без явной активации |
| Background tasks while user-AFK | Реализовано через `run_in_background: true` на Agent calls — мы используем |
| Hypothetical future feature | Не существует в публичном API сейчас |

**Итог:** ничего «не включаем» — фичи с таким именем нет. Вместо неё **используем background-mode** на heavy tasks (npm install, длинные scans).

### «Функция outcomes»

Тоже не существующая named фича. РЕАЛЬНОЕ соответствие:

| Если ты имел в виду... | То это |
|---|---|
| Outcome-based goal tracking | KPI таблицы в MARKETING.md + audit_log + Yandex.Metrica goals — уже работает |
| Slash command `/outcomes` | Не существует. Можно создать как skill если нужен |
| Outcome reports от агента | Можем добавить в session-notes.md auto-update |

### «Мультиагентная оркестрация» — РЕАЛЬНО, и у нас есть

Это **настоящая** возможность. У нас уже:
- **6 subagents** в `.claude/agents/` (backend / node / react / fullstack / typescript / sql)
- **39 skills** в `.claude/skills/` (engineering, marketing, PM, system)
- **Agent tool** который вызывает subagents с параметром `subagent_type`
- **Parallel invocation** — несколько Agent tool calls в одном message → выполняются одновременно

Ниже — playbook как этим пользоваться правильно.

---

## 1. Когда использовать subagents vs основной поток

| Задача | Подход |
|---|---|
| Точечная правка известного места | **Direct** (Edit / Read / Bash) — быстрее |
| Поиск кода / файлов | `Explore` subagent |
| Параллельный аудит 4 разных областей | 4× `general-purpose` или специализированные subagents в одном message |
| Глубокий backend refactor | `backend-developer` subagent |
| React-performance review | `react-specialist` subagent |
| TS-types complexity | `typescript-pro` subagent |
| SQL-query optimization | `sql-pro` subagent |
| Stack-spanning feature | `fullstack-developer` subagent |
| Pure code lookup ("где X") | `Explore` (быстрый, read-only) |

---

## 2. Параллельная оркестрация — паттерны

### Паттерн A: Independent multi-domain audit

Один message → 4 Agent calls parallel. Каждый отвечает за свой домен. Финальный ответ — синтез.

```
Message 1 (parallel):
  - Agent(general-purpose): "Audit backend routes for N+1, dead code, sec gaps"
  - Agent(general-purpose): "Audit frontend bundle size + dead components"
  - Agent(Explore):         "Find all uses of /api/payments — frontend callers"
  - Agent(general-purpose): "Audit npm deps for outdated + vulns"

Message 2 (after all return):
  Synthesize findings → ranked Pareto list of fixes
```

Уже использовали так в нашей session-notes.md (см. backend audit + bundle audit + cross-deps).

### Паттерн B: Sequential domain handoff

Когда задача требует output одного агента как input другому.

```
Step 1: Agent(typescript-pro) → designs type-safe API contract
Step 2: Agent(backend-developer) → implements server side using contract
Step 3: Agent(react-specialist) → builds UI consuming that API
Step 4: Agent(sql-pro) → optimizes the queries that backend uses
```

Каждый шаг — отдельный message, чтобы input был полным.

### Паттерн C: Spec-first / Council-driven

Перед большой фичей — Council pass через 4 viewpoints в одном message:

```
Agent(general-purpose) ×4 simultaneously:
  - "Backend Eng perspective: <feature>"
  - "UX Designer perspective: <feature>"
  - "PM perspective: <feature>"
  - "Security perspective: <feature>"
  
→ Я синтезирую → если все 4 за — приступаю.
   Если 1+ против — escalate к owner.
```

Этот паттерн внедрён по всему проекту (см. session-notes «Council vetted» commits).

---

## 3. Skills routing — когда какой

См. `CLAUDE.md` § «Skill routing». Ключевые triggers:

| Запрос пользователя | Skill |
|---|---|
| «прибавь категорию» | `feature-prioritisation` для решения "сейчас или потом" |
| «напиши лендинг» | `frontend-design` |
| «убери AI-привкус из текста» | `stop-slop` |
| «найди проблемы в недавних коммитах» | `review` или `pr-review-expert` |
| «проверь security» | `security-watch` (manual deep) или daily cron `security-watch.yml` |
| «JSON-LD на эту страницу» | `geo-schema` |
| «прoroduct launch плана» | `product-launch-checklist` |
| «новый skill сделай» | `skill-creator` |
| «потенциал ROI идеи» | `rice-prioritisation` |
| «email-sequence» | `email-campaign` |

---

## 4. Background mode — как использовать

Anthropic API + Claude Code SDK поддерживают `run_in_background: true` на Agent invocations. Используем когда:

- npm install / build занимает >2 мин — фоновый job, продолжаем работу
- Heavy multi-file refactor через subagent
- Cron-like security scan

**Антипаттерн:** spawning агента на 3-секундную задачу с `background=true` → overhead больше чем задача.

---

## 5. Когда «активируем» что-то новое

При получении VPS:
- ✅ **GitHub Actions security-watch.yml** — уже работает (daily 06:00 UTC). При деплое VPS ничего не меняется.
- ✅ **Sentry beforeSend filter** — уже wired, активируется при `VITE_SENTRY_DSN` set.
- ✅ **Yandex.Metrica goals** — wired, активируются при `VITE_METRICA_ID` set + cookie consent.
- ✅ **bash scripts/monitor-api.sh** — production health monitor. Установить как systemd timer на VPS (см. `deploy/security-scan.timer` как шаблон).
- 🟡 **Webhook auto-issue creator** (security-watch.yml) — открывает GitHub issue если найдены critical vulns.

При получении BePaid live keys:
- ✅ **Real payments path** — payment_orders + HMAC + amount-validate + audit_log — всё готово.
- ✅ **Refund process** — `/legal/refund` page + email admin@ardesign.by + audit_log хранение 24 мес.

---

## 6. Что НЕ внедряем (Council отклонил)

| Идея | Почему не |
|---|---|
| Anthropic Managed Agents (Cloud) | $0.08/час session × Python runtime — не для Node |
| `claude-mem` cross-session memory | Конфликт с session-per-branch git workflow |
| `obra/superpowers` framework | Heavy methodology, конфликт с нашим routing |
| Hosted multi-agent orchestrator (n8n) | n8n не на roadmap |
| Self-host Hunyuan3D GPU | Только когда volume >5k моделей/мес (Phase 5) |

См. полный список в `CLAUDE.md` § «External tools — rejected».

---

## 7. Pre-VPS план orchestration

Пока ждём VPS — agent-driven работа продолжается:

| Задача | Agent | Когда |
|---|---|---|
| Финальная legal проверка docs/legal/ | `general-purpose` audit-агент | Done (этот батч) |
| Pre-deploy runbook | direct edit | Done (`docs/DEPLOY-RUNBOOK.md`) |
| `.env.production.example` template | direct edit | Done |
| Refund page audit (90-З compliance) | `general-purpose` | Done в предыдущем батче |
| Cookie banner audit (99-З) | direct grep | Done ранее |
| Strategy doc rewrite (v2.0) | direct edit | Done |
| Bank analysis для founder | direct write (research-агент уровень) | Done |
| Content factory templates | direct write | Done |
| Brand kit | direct write | Done |
| SDK spec | direct write | Done |
| Pilot playbook | direct write | Done |
| Manufacturer seed data | direct edit | Done |

**Ничего критичного не осталось pre-VPS.** Дальше — реактивно: получили VPS → шаг 1 в DEPLOY-RUNBOOK.md.

---

## 8. После VPS — agent-driven launch sequence

Когда придут credentials:
1. Я **NOT auto-deploy** — security: deploy всегда от tебя через ssh с твоего ноутбука
2. Я даю step-by-step команды + проверяю output
3. После каждого шага — smoke + audit
4. Если smoke fail — diagnose через `Explore` agent (поиск logs) + `general-purpose` (root-cause)
5. Финальный gate перед публичным launch — `Council` через 4 viewpoints

---

*Документ — practical reality check. Buzzword-features (dreaming, outcomes) — explicit no-go без существующего API. Реальная мульти-агент оркестрация — у нас уже есть, используем по паттернам выше.*
