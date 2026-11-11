/**
 * Права помощников владельца (staff permissions).
 * Единый источник для клиента (скрытие вкладок, чекбоксы) и сервера
 * (requirePermission, валидация). Владелец имеет все права неявно, плюс
 * исключительное право `staff` (управление помощниками) — его НИКОГДА
 * нельзя выдать, поэтому оно не входит в PERMISSIONS.
 */
export const PERMISSIONS = [
  { key: "products",  label: "Модерация товаров",        hint: "Каталог: правка, скрытие, удаление, загрузка моделей" },
  { key: "sellers",   label: "Продавцы и пользователи",  hint: "Список, планы, роли продавец/пользователь, слияние" },
  { key: "inquiries", label: "Заявки",                   hint: "Заявки покупателей по всем продавцам" },
  { key: "analytics", label: "Аналитика",                hint: "Обзор, статистика, AR Scout, анализ болей" },
  { key: "invites",   label: "Инвайты продавцов",        hint: "Создание и отзыв инвайт-кодов" },
  { key: "content",   label: "Тексты и импорт",          hint: "Импорт товаров, SEO-диагностика" },
  { key: "security",  label: "Безопасность",             hint: "Журнал, health, кэш, диагностика, настройки защиты" },
] as const;

export type Permission = typeof PERMISSIONS[number]["key"];

export const PERMISSION_KEYS: readonly Permission[] = PERMISSIONS.map(p => p.key);

export const PERMISSION_LABELS: Record<Permission, string> =
  Object.fromEntries(PERMISSIONS.map(p => [p.key, p.label])) as Record<Permission, string>;

/** Право только для владельца — выдать помощнику нельзя. */
export const OWNER_ONLY_PERMISSION = "staff" as const;

export function isPermission(v: unknown): v is Permission {
  return typeof v === "string" && (PERMISSION_KEYS as readonly string[]).includes(v);
}
