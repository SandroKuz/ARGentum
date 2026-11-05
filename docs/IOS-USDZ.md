# iOS Quick Look — USDZ (ноябрь 2026)

**Серверной конвертации GLB → USDZ больше нет.**

`<model-viewer>` генерирует USDZ сам, прямо в Safari на iPhone, из того же GLB,
если атрибут `ios-src` НЕ задан (model-viewer ≥ 1.9; у нас 4.2 —
`const generateUsdz = !this.iosSrc` в `[$openIOSARQuickLook]`).

Почему отказались от `scripts/glb-to-usdz.ts` (three.js в Node):
- в Node нет браузерного декодера изображений → USDZExporter терял **все
  текстуры** (проверено: 0 картинок внутри каждого `.usdz` в репо) — на iPhone
  модели были серыми;
- USDZ создавался только на деплое → новые товары продавцов не имели AR на
  iPhone до следующего деплоя.

Следствия:
- `ios-src` не задаём ни в `ModelPage`, ни в `TryARPage`;
- шаг `npm run convert:usdz` удалён из `deploy/update.sh` и `setup-hoster-by.sh`;
- ручной путь Quick Look в `useArSession` срабатывает только при явном `iosSrc`.

Проверить на реальном iPhone (headless-браузер Quick Look не открывает): модель
в AR должна быть с текстурами; первая генерация занимает 1–3 с.
