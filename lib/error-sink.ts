/**
 * error-sink — единая шина серверных ошибок для агента-надзирателя.
 *
 * Принцип: каждая «громкая» ошибка (Express error handler, upload-glb,
 * payment webhook, и т.п.) пушит запись сюда через {@link recordError}.
 * Раз в N минут makeErrorReporterAgent читает буфер и отправляет дайджест
 * в Telegram (founder chat). Анти-спам: группируем по `key`, считаем
 * `count`, последнее сообщение помещаем в `lastMessage`.
 *
 * Не блокирующее: при OOM (>RING_SIZE) самые старые записи вытесняются.
 */

export interface ErrorEntry {
  /** Стабильный ключ для дедупликации, e.g. "upload-glb:write-failed". */
  key: string;
  /** Полный текст последнего вхождения. */
  lastMessage: string;
  /** Кол-во раз с момента последней отправки. */
  count: number;
  /** Unix ms первого вхождения в текущем «окне». */
  firstAt: number;
  /** Unix ms последнего вхождения. */
  lastAt: number;
  /** Доп-контекст (productId/userId/route) — попадает в Telegram-сообщение. */
  context?: Record<string, unknown>;
}

const RING_SIZE = 200;
const bucket = new Map<string, ErrorEntry>();

export function recordError(
  key: string,
  message: string,
  context?: Record<string, unknown>,
): void {
  const now = Date.now();
  const existing = bucket.get(key);
  if (existing) {
    existing.count += 1;
    existing.lastAt = now;
    existing.lastMessage = message;
    if (context) existing.context = { ...existing.context, ...context };
    return;
  }
  if (bucket.size >= RING_SIZE) {
    // вытесняем самую старую запись
    const oldest = [...bucket.entries()].sort((a, b) => a[1].lastAt - b[1].lastAt)[0];
    if (oldest) bucket.delete(oldest[0]);
  }
  bucket.set(key, { key, lastMessage: message, count: 1, firstAt: now, lastAt: now, context });
}

/** Достаём накопленные ошибки и СБРАСЫВАЕМ буфер (agent делает это раз в N мин). */
export function drainErrors(): ErrorEntry[] {
  const snapshot = [...bucket.values()].sort((a, b) => b.count - a.count);
  bucket.clear();
  return snapshot;
}

/** Для /api/admin/diag — нерасрушающий взгляд на текущий буфер. */
export function peekErrors(): ErrorEntry[] {
  return [...bucket.values()].sort((a, b) => b.count - a.count);
}
