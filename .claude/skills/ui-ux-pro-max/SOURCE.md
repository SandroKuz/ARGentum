# Source

- Repo: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- Commit: `b7d5353e0130feb8c5574ef1251f8a1db1873ccb` (папка `.claude/skills/ui-ux-pro-max`)
- License: MIT (© 2024 Next Level Builder) — `LICENSE` из корня репо
- Установлено: 2026-11-06

## Review notes
- `scripts/search.py`, `core.py`, `design_system.py`, `reasoning_contract.py` — только stdlib
  (argparse, csv, json, re, difflib, pathlib, tempfile…). Нет сети, subprocess, eval, чтения
  секретов (единственное `os.environ` — `COLORTERM` для цвета вывода). BM25-поиск по локальным CSV в `data/`.
- Запись на диск — только с явным `--persist`: `design-system/<slug>/MASTER.md` в `--output-dir`
  (slug санитизируется, без path traversal; без `--force` существующий файл не перезаписывается).
- Данные CSV проверены grep'ом на инъекции/трекинг — только ссылки на документацию (fonts.google.com, react.dev и т.п.).
- **Удалено:** `scripts/tests/` и `scripts/validate_data.py` (инструменты мейнтейнера),
  `data/phosphor-icons-upstream.json` и `data/google-font-licenses.json` (снапшоты upstream-каталогов,
  используются только валидацией/тестами; −1.25 MB).
- **Изменено в SKILL.md:** путь `${CLAUDE_PLUGIN_ROOT}/.claude/skills/...` (layout плагина) заменён
  на абсолютный `$(git rev-parse --show-toplevel)/.claude/skills/ui-ux-pro-max/scripts/search.py`;
  ссылка на README (не скопирован) заменена на пометку «stdlib, без сети».
- Приоритет: `DESIGN.md` проекта важнее рекомендаций поиска (CLAUDE.md § «Frontend references»).
  `--persist` в этом репо без запроса пользователя не использовать — источник истины уже `DESIGN.md`.
