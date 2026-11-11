# Source

- Repo: https://github.com/addyosmani/web-quality-skills — `skills/core-web-vitals/`
- Commit: `afa8da942115f2961fdbfa80807ea0b232ff6c00`
- License: MIT (© 2026 Addy Osmani) — `LICENSE` из корня репо
- Установлено: 2026-11-06

## Review notes
- `SKILL.md` + `references/{LCP,INP,CLS}.md` — чистый markdown. Скриптов, хуков, сети нет.
- **Добавлено:** `references/MEASUREMENT.md` и `references/RUM.md` из соседнего скилла
  `skills/performance/references/` того же коммита — SKILL.md на них ссылается.
- **Изменено в SKILL.md:** ссылки `../performance/references/*.md` → `references/*.md`;
  ссылка на `../performance/SKILL.md` (не вендорен) заменена текстовой пометкой.
- `RUM.md` сам требует согласия перед добавлением телеметрии; для ARdesign это также
  cookie-consent (99-З) — Метрика грузится только после согласия.
- Скилл `perf-lighthouse` в этом репо НЕТ — он из `tech-leads-club/agent-skills`.
