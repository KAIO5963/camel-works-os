"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { SessionUser } from "@/lib/types";

export interface OrgUser {
  id: string;
  name: string;
  title: string;
  role: string;
  email: string;
}

interface ToastItem {
  id: string;
  type: "success" | "error" | "info";
  message: string;
}

interface AppContextValue {
  user: SessionUser | null;
  orgUsers: OrgUser[];
  loading: boolean;
  includeTax: boolean;
  setIncludeTax: (val: boolean) => void;
  refreshAuth: () => Promise<SessionUser | null>;
  logout: () => Promise<void>;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [orgUsers, setOrgUsers] = useState<OrgUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [includeTax, setIncludeTaxState] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("camel_works_tax_mode");
      if (saved === "incl") setIncludeTaxState(true);
    } catch {
      // ignore
    }
  }, []);

  const setIncludeTax = useCallback((val: boolean) => {
    setIncludeTaxState(val);
    try {
      localStorage.setItem("camel_works_tax_mode", val ? "incl" : "excl");
    } catch {
      // ignore
    }
  }, []);

  const showToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setOrgUsers([]);
        return null;
      }
      const data = await res.json();
      setUser(data.user ?? null);
      setOrgUsers(data.users ?? []);
      return data.user ?? null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setOrgUsers([]);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        orgUsers,
        loading,
        includeTax,
        setIncludeTax,
        refreshAuth,
        logout,
        showToast,
      }}
    >
      {children}
      {/* Toast Notifications */}
      <div className="no-print fixed bottom-20 right-4 z-50 flex flex-col gap-2 md:bottom-5">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium shadow-lg transition-all ${
              t.type === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : t.type === "info"
                ? "border-sky-200 bg-sky-50 text-sky-900"
                : "border-emerald-200 bg-[#0F2540] text-white"
            }`}
          >
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
