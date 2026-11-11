# Source

- Repo: https://github.com/wshobson/agents — `plugins/accessibility-compliance/skills/wcag-audit-patterns/`
- Commit: `4bde3168b43c0655c4d00ea2726e631719908a6d`
- License: MIT (© 2024 Seth Hobson) — `LICENSE` из корня репо
- Установлено: 2026-11-06

## Review notes
- `SKILL.md` + `references/details.md` — чистый markdown (чек-лист WCAG 2.2, примеры HTML/CSS/JS,
  пример axe-core + Playwright). Скриптов, хуков, сети нет.
- `npx @axe-core/cli` / `npx pa11y` / `lighthouse` упомянуты только как текстовые примеры — ставить
  что-либо только с согласия пользователя.
- Изменений нет. Для ARdesign: `<html lang="ru">`, контрасты сверять с токенами `DESIGN.md`.
