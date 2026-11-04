<div align="center">
  <img src="public/logo.svg" width="80" height="80" alt="ARdesign" />
  <h1>ARdesign</h1>
  <p><strong>Примерь интерьер до покупки — WebAR прямо в браузере</strong></p>
  <p>
    <a href="https://ardesign.by">ardesign.by</a> ·
    <a href="https://github.com/SandroKuz/ARGentum/pulls">Pull Requests</a> ·
    <a href="https://github.com/SandroKuz/ARGentum/issues">Issues</a>
  </p>
</div>

---

## О проекте

**ARdesign** — первая WebAR-платформа в Беларуси для примерки дверей и мебели в интерьере.  
Без приложений. Без замерщика. Наведи камеру — и дверь появится в твоей комнате.

```
Традиционный магазин: "Вот каталог, представьте сами"
ARdesign:          "Вот ваша дверь в вашей квартире, прямо сейчас"
```

## Стек

| Слой | Технология |
|------|-----------|
| Frontend | React 19 + TypeScript + Vite + hand-written CSS |
| Backend | Express.js + SQLite (better-sqlite3) |
| AR | @google/model-viewer (WebAR, без приложения) |
| Auth | JWT HS256 + bcrypt(12) + HttpOnly cookies |
| 3D Pipeline | Meshy AI: фото → GLB за 30 секунд |
| Deploy | cloudvps.by (BeCloud) — VPS в РБ (требование 99-З) |

## Быстрый старт

```bash
# 1. Зависимости
npm install

# 2. Переменные окружения
cp .env.example .env
# Заполни JWT_SECRET и MESHY_API_KEY

# 3. Запуск
npm run dev          # frontend (Vite, port 5173)
npx tsx server.ts    # backend (port 3000)
```

## Команды

```bash
npm run dev          # frontend dev server
npm run build        # production build
npx tsx server.ts    # backend
npx tsc --noEmit     # type check
bash scripts/monitor.sh  # quality gate
```

## Структура

```
src/
  components/    — UI компоненты (Logo, ARViewer, PaywallModal…)
  pages/         — страницы (Home, Catalog, Model, Auth, Billing…)
  hooks/         — useSession, useToast, useWishlist…
  lib/           — apiFetch, haptic
server.ts        — Express API + SQLite
deploy/          — nginx, systemd, скрипты VPS (cloudvps.by)
docs/legal/      — юридический пакет РБ (7 документов)
docs/STRATEGY.md — стратегия 2025-2027
```

## Деплой на cloudvps.by (BeCloud)

```bash
# Настройка VPS (один раз) — на сервере, от root
sudo bash deploy/setup-hoster-by.sh    # имя legacy, провайдер cloudvps.by

# Обновление кода (каждый деплой)
cd ~/ARGentum && git pull && sudo bash deploy/update.sh
```

## Безопасность

- JWT алгоритм зафиксирован: `HS256`
- Все SQL через prepared statements
- Rate limiting на всех auth-эндпоинтах
- CSP via Helmet (`wasm-unsafe-eval` для model-viewer)
- `npm audit` → 0 уязвимостей
- Согласие на обработку ПД при регистрации (Закон РБ 99-З)

## Лицензия

Proprietary — © 2026 ARdesign, Минск, Беларусь
