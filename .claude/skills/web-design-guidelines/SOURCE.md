# Source

- Skill: https://github.com/vercel-labs/agent-skills — `skills/web-design-guidelines/SKILL.md`,
  commit `1a2c79d4e6c4a2283dc2c614b6538cbe1ed5ca62`
- Guidelines: https://github.com/vercel-labs/web-interface-guidelines — `command.md`,
  commit `434b7f91364665f2f733b310ec54809bf8f37937` → `references/guidelines.md`
- License: MIT. `agent-skills` объявляет MIT в README (отдельного LICENSE-файла нет);
  `LICENSE` здесь — из `web-interface-guidelines` (MIT, © 2025 Vercel Labs, тот же владелец).
- Установлено: 2026-11-06

## Review notes
- Оригинальный SKILL.md при каждом запуске делал WebFetch `raw.githubusercontent.com/.../main/command.md` —
  т.е. исполнял удалённые, изменяемые инструкции. **Изменено:** вместо этого читается
  закреплённая копия `references/guidelines.md` (сверена построчно, только правила UI-ревью).
- Скриптов, хуков, сети нет.
- Нюанс для ARdesign: правило «Title Case для заголовков/кнопок» — для английского; в русском UI
  не применять. Тексты бренда — по `DESIGN.md` / `docs/BRAND-KIT.md`.
