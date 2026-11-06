# Source

- Repo: https://github.com/thelobbi/claude — `plugins/react-animation-studio/skills/css-animations/SKILL.md`
- Commit: `f971cbfa27f0d1cd9d885bb9ae0f325dbe90dc27`
- License: MIT (© 2024 Brookside BI) — `LICENSE` плагина `react-animation-studio` (корень репо тоже MIT)
- Установлено: 2026-11-06

## Review notes
- Один `SKILL.md`, чистый markdown (keyframes, transitions, Tailwind-утилиты, reduced-motion).
  Скриптов, хуков, сети нет. Хуки/скрипты плагина не копировались.
- Источник некрупный (~20★). Другие кандидаты с тем же именем отклонены:
  `pluginagentmarketplace/custom-plugin-css` — проприетарная лицензия «All Rights Reserved»
  (отзываемая, не MIT/Apache) + авто-хуки; `heygen-com/hyperframes` — в текущем HEAD скилла
  `css-animations` нет (и он был про seek-анимации в видео-рендере, не про веб-UI).
- Изменений нет. Оговорки для ARdesign: пример `transition: all` противоречит
  `web-design-guidelines` (перечислять свойства явно); Tailwind в проекте нет (hand-written CSS);
  `border-blue-500` и т.п. — заменять токенами `DESIGN.md`.
