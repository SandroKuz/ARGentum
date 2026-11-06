# Source

- Скопировано из: https://github.com/sickn33/antigravity-awesome-skills — `skills/scroll-experience/`
- Commit: `828257c3037dc7c3c3ec987decc5a603025a0ce5`
- Upstream-оригинал: https://github.com/vibeforge1111/vibeship-spawner-skills — `maker/scroll-experience/`
  (commit `70b2e1062fc6a38fce854226c27097a87732cb5f`, формат YAML, не SKILL.md; Apache-2.0 объявлена
  в `package.json` и README, отдельного LICENSE-файла в репо нет — текст: https://www.apache.org/licenses/LICENSE-2.0)
- Лицензии копии: код — MIT (`LICENSE`), тексты — CC BY 4.0 (`LICENSE-CONTENT`) antigravity;
  оба файла приложены. Атрибуция: vibeship-spawner-skills (Apache-2.0) → antigravity-awesome-skills.
- Установлено: 2026-11-06

## Review notes
- `SKILL.md` + `references/detailed-guide.md` — чистый markdown (GSAP/Motion/CSS scroll-timeline
  примеры, a11y, производительность). Скриптов, хуков, сети нет.
- Поля фронтматтера `risk`/`source`/`date_added` — метаданные каталога, Claude Code их игнорирует.
- Изменений нет. Для ARdesign: `DESIGN.md` важнее — reveal только через `animation-timeline: view()`
  с фолбэком, без scroll-hijack, `prefers-reduced-motion` гасит всё; GSAP в проект не добавлять без запроса.
