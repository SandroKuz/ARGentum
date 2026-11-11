# Source

- Repo: https://github.com/tech-leads-club/agent-skills — `packages/skills-catalog/skills/(performance)/perf-lighthouse/`
- Commit: `8658b6658c762b9e5efd3956ed35a51c41bdf6c3`
- License: MIT (© 2026 Tech Leads Club) — `LICENSE` из корня репо
- Установлено: 2026-11-06

## Review notes
- Один `SKILL.md`, чистый markdown (CLI/Node API Lighthouse, budgets, LHCI, разбор JSON).
  Скриптов, хуков, сети нет.
- **Изменено (4 строки):**
  - `npm install -g lighthouse` и `npm install -g @lhci/cli` → пометка «без глобальных установок,
    спросить пользователя, затем `npx <pkg>@<версия>` / devDependency» (глобальная установка пишет вне проекта).
  - `temporaryPublicStorage: true` → `false` и `target: 'temporary-public-storage'` → `'filesystem'`:
    оригинал загружал Lighthouse-отчёты в публичное хранилище Google (утечка URL/структуры стенда).
- Упоминания `perf-web-optimization` / `perf-astro` относятся к соседним скиллам upstream (не вендорены).
