/**
 * Redirects to /login?from=<current-path> if no authenticated user.
 * After login the user is sent back to where they came from.
 *
 * `requireRole`: если задано, не-подходящего пользователя редиректит в /
 * (например, покупателю нечего делать в /dashboard продавца).
 */
import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useSession } from "./useSession";

type Role = "user" | "seller" | "admin";

export function useAuthGuard(requireRole?: Role | Role[]) {
  const { user, loading } = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate(`/login?from=${encodeURIComponent(location.pathname)}`, { replace: true });
      return;
    }
    if (requireRole) {
      const allowed = Array.isArray(requireRole) ? requireRole : [requireRole];
      if (!allowed.includes(user.role)) {
        navigate("/", { replace: true });
      }
    }
  }, [user, loading, navigate, location.pathname, requireRole]);

  return { user, loading };
}
