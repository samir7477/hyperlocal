"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const storedUser = window.localStorage.getItem("hyer-user");
      if (storedUser) setUser(JSON.parse(storedUser));
    } catch {
      window.localStorage.removeItem("hyer-user");
      window.localStorage.removeItem("hyer-token");
    }
    setReady(true);
  }, []);

  const authenticate = useCallback(async (endpoint, credentials) => {
    const result = await apiRequest(`/auth/${endpoint}`, {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    window.localStorage.setItem("hyer-token", result.token);
    window.localStorage.setItem("hyer-user", JSON.stringify(result.user));
    setUser(result.user);
    return result.user;
  }, []);

  const login = useCallback((credentials) => authenticate("login", credentials), [authenticate]);
  const register = useCallback((credentials) => authenticate("register", credentials), [authenticate]);
  const logout = useCallback(() => {
    window.localStorage.removeItem("hyer-token");
    window.localStorage.removeItem("hyer-user");
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, ready, login, register, logout }), [user, ready, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
