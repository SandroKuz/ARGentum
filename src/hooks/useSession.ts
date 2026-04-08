import { useState, useEffect, createContext, useContext } from "react";
import type { User, Quota } from "../types";
import { getMe, getQuota, clearToken, isApiError } from "../lib/api";

interface SessionCtx {
  user: User | null;
  quota: Quota | null;
  loading: boolean;
  setUser: (u: User | null) => void;
  refreshQuota: () => Promise<void>;
  logout: () => void;
}

export const SessionContext = createContext<SessionCtx>({
  user: null,
  quota: null,
  loading: true,
  setUser: () => {},
  refreshQuota: async () => {},
  logout: () => {},
});

export function useSession() {
  return useContext(SessionContext);
}

export function useSessionProvider(): SessionCtx {
  const [user, setUser] = useState<User | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshQuota = async () => {
    try {
      setQuota(await getQuota());
    } catch (e: unknown) {
      if (isApiError(e) && e.status === 401) { clearToken(); setUser(null); setQuota(null); }
    }
  };

  useEffect(() => {
    (async () => {
      const me = await getMe();
      setUser(me);
      await refreshQuota();
      setLoading(false);
    })();
  }, []);

  const logout = () => {
    clearToken();
    setUser(null);
    setQuota(null); // clear immediately; anonymous quota will be re-fetched if needed
  };

  return { user, quota, loading, setUser, refreshQuota, logout };
}
