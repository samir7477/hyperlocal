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

  const login = useCallback(async (credentials) => {
    const result = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    window.localStorage.setItem("hyer-token", result.token);
    window.localStorage.setItem("hyer-user", JSON.stringify(result.user));
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(async (credentials) => {
    const result = await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    window.sessionStorage.setItem("hyer-otp-token", result.verificationToken);
    window.sessionStorage.setItem("hyer-otp-delivery", JSON.stringify(result.delivery));
    return result;
  }, []);
  const logout = useCallback(() => {
    window.localStorage.removeItem("hyer-token");
    window.localStorage.removeItem("hyer-user");
    setUser(null);
  }, []);
  const replaceSession = useCallback((session) => {
    window.localStorage.setItem("hyer-token", session.token);
    window.localStorage.setItem("hyer-user", JSON.stringify(session.user));
    setUser(session.user);
    return session.user;
  }, []);
  const updateUser = useCallback((updates) => {
    const storedUser = window.localStorage.getItem("hyer-user");
    const next = storedUser ? { ...JSON.parse(storedUser), ...updates } : null;
    if (next) window.localStorage.setItem("hyer-user", JSON.stringify(next));
    setUser((current) => current && next ? { ...current, ...updates } : current);
  }, []);

  const value = useMemo(
    () => ({ user, ready, login, register, logout, replaceSession, updateUser }),
    [user, ready, login, register, logout, replaceSession, updateUser]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
