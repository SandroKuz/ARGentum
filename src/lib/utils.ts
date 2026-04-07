/** Shared utility functions — no side effects, no imports from project internals */

/** Format BYN price for Russian locale: 1234 → "1 234 BYN" */
export function formatPrice(p: number): string {
  return p.toLocaleString("ru-RU") + " BYN";
}

/**
 * Convert an email to a URL-safe seller slug.
 * Mirrors the SQL expression: REPLACE(REPLACE(LOWER(email),'@','-'),'.', '-')
 * e.g. "user@firma.by" → "user-firma-by"
 */
export function emailToSlug(email: string): string {
  return email.replace(/[@.]/g, "-").toLowerCase();
}
