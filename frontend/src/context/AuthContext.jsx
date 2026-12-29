import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authApi } from "../api";
import { tokenStore } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(async ({ silent = true } = {}) => {
    const tokens = tokenStore.get();
    tokenStore.clear();
    setUser(null);
    if (tokens?.refresh) authApi.logout(tokens.refresh).catch(() => {});
    if (!silent) return;
  }, []);

  const refreshUser = useCallback(async () => {
    if (!tokenStore.get()?.access) {
      setUser(null);
      return null;
    }
    try {
      const { data } = await authApi.me();
      setUser(data);
      return data;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  const loginWithTokens = useCallback(
    async (tokens) => {
      tokenStore.set({ access: tokens.access, refresh: tokens.refresh });
      return refreshUser();
    },
    [refreshUser]
  );

  useEffect(() => {
    refreshUser().finally(() => setLoading(false));
    const onLogout = () => setUser(null);
    window.addEventListener("ahoum:logout", onLogout);
    return () => window.removeEventListener("ahoum:logout", onLogout);
  }, [refreshUser]);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      isCreator: Boolean(user?.is_creator),
      setUser,
      loginWithTokens,
      refreshUser,
      logout,
    }),
    [user, loading, loginWithTokens, refreshUser, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
