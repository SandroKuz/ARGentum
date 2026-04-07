/**
 * useDemoQuota — localStorage-based demo tracking.
 * 3 free AR views without registration, no backend required.
 * Creates FOMO / scarcity on every screen.
 */

const DEMO_KEY = "dsar_demo_used";
const DEMO_LIMIT = 3;

export function getDemoUsed(): number {
  try { return parseInt(localStorage.getItem(DEMO_KEY) ?? "0", 10); }
  catch { return 0; }
}

export function getDemoRemaining(): number {
  return Math.max(0, DEMO_LIMIT - getDemoUsed());
}

export function incrementDemo(): boolean {
  const used = getDemoUsed();
  if (used >= DEMO_LIMIT) return false; // not allowed
  try { localStorage.setItem(DEMO_KEY, String(used + 1)); } catch { /**/ }
  return true;
}

export function isDemoExhausted(): boolean {
  return getDemoUsed() >= DEMO_LIMIT;
}

/** Human-readable scarcity label for hero / CTA */
export function getDemoLabel(): string {
  const r = getDemoRemaining();
  if (r === 0) return "Демо-режим исчерпан — нужна регистрация";
  if (r === 1) return "⚡ Осталась 1 бесплатная примерка из 3";
  if (r === 2) return "⚡ Осталось 2 бесплатных примерки из 3";
  return `✓ ${r} бесплатных примерки · без регистрации`;
}
