# Source

- Repo: https://github.com/Leonxlnx/taste-skill
- Commit: `717446e07a78d4e6d7918b1fde1a263378eebac9` (последняя однофайловая версия `skills/taste-skill/SKILL.md` с `name: design-taste-frontend`, до перехода на v2-кит)
- License: MIT (© 2026 Leonxlnx) — `LICENSE` из того же коммита
- Установлено: 2026-11-06

## Review notes
- Скопирован только `SKILL.md` (чистый markdown, 87 KB). Скриптов, хуков, сетевых вызовов нет.
- Текущий HEAD (`9b4bf93`, tasteskill 2.5) НЕ взят: 40 MB, 1617 файлов, Node-скрипты с headless Chrome
  и загрузкой фото/иконок — невозможно полноценно проверить, и это генератор целых сайтов, а не гайд.
- Содержит `npm install …` / `npx shadcn …` и ссылки на picsum/simpleicons только как текстовые
  рекомендации — сам ничего не ставит и не запускает.
- Приоритет: `DESIGN.md` и `src/index.css` проекта важнее этого скилла (CLAUDE.md § «Frontend references»).
  Явные конфликты с нашей системой: стек Tailwind/Motion по умолчанию (у нас hand-written CSS),
  «Page Theme Lock» (у нас намеренные тёмные `.sr-dark` моменты), запрет тире `—` (в русской
  типографике тире обязательно), запрет кремовых фонов (`--sr-paper #FBFAF8` — решение бренда).
