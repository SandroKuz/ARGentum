/**
 * Redirects to /login if no authenticated user.
 * Call at the top of any protected page component.
 */
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSession } from "./useSession";

export function useAuthGuard() {
  const { user, loading } = useSession();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate("/login", { replace: true });
    }
  }, [user, loading, navigate]);

  return { user, loading };
}
