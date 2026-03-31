/**
 * Redirects to /login?from=<current-path> if no authenticated user.
 * After login the user is sent back to where they came from.
 */
import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useSession } from "./useSession";

export function useAuthGuard() {
  const { user, loading } = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!loading && !user) {
      navigate(`/login?from=${encodeURIComponent(location.pathname)}`, { replace: true });
    }
  }, [user, loading, navigate, location.pathname]);

  return { user, loading };
}
