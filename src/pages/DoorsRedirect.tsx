/**
 * 301-redirect со старых URL /doors/:category → новые чистые /:category.
 * SEO-safe: Google перенесёт link-equity.
 *
 * Используется только в роутере как element старых маршрутов.
 */
import { useParams, Navigate, useSearchParams } from "react-router-dom";

export function DoorsRedirect() {
  const { category, manufacturer } = useParams<{ category: string; manufacturer?: string }>();
  const [sp] = useSearchParams();
  if (!category) return <Navigate to="/" replace />;
  const path = manufacturer ? `/${category}/${manufacturer}` : `/${category}`;
  const qs = sp.toString();
  return <Navigate to={qs ? `${path}?${qs}` : path} replace />;
}
