"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  Calculator,
  CalendarRange,
  Camera,
  CheckSquare,
  ClipboardList,
  FilePlus2,
  FileSignature,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { ROLE_LABELS } from "@/lib/types";

const NAV_ITEMS = [
  { href: "/", label: "ダッシュボード", shortLabel: "ホーム", icon: LayoutDashboard },
  { href: "/projects", label: "案件・現場管理", shortLabel: "案件", icon: Building2 },
  { href: "/schedule", label: "工程管理（ガント）", shortLabel: "工程表", icon: CalendarRange },
  { href: "/budgets", label: "実行予算・原価管理", shortLabel: "実行予算", icon: Calculator },
  { href: "/rfqs", label: "見積依頼・相見積", shortLabel: "見積依頼", icon: ClipboardList },
  { href: "/orders", label: "発注管理・承認", shortLabel: "発注管理", icon: FileSignature },
  { href: "/change-orders", label: "追加変更工事", shortLabel: "追加変更", icon: FilePlus2 },
  { href: "/cashflow", label: "請求・支払・資金繰り", shortLabel: "資金繰り", icon: Wallet },
  { href: "/vendors", label: "協力業者管理", shortLabel: "業者", icon: Users },
  { href: "/tasks", label: "タスク管理", shortLabel: "タスク", icon: CheckSquare },
  { href: "/documents", label: "現場帳票・リマインド", shortLabel: "帳票", icon: FileText },
  { href: "/ai-hub", label: "AI議事録・見積・照合", shortLabel: "AIハブ", icon: Sparkles },
  { href: "/photos", label: "工事写真・台帳", shortLabel: "写真", icon: Camera },
  { href: "/settings", label: "設定・監査・バックアップ", shortLabel: "設定", icon: Settings },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, includeTax, setIncludeTax, logout } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#0F2540] border-t-transparent" />
          <p className="text-sm font-medium text-slate-600">
            CAMEL WORKS OS を読み込み中...
          </p>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Left Sidebar (Deep Navy) */}
      <aside className="no-print hidden w-64 shrink-0 flex-col bg-[#0F2540] text-slate-100 lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-sm font-extrabold tracking-tight text-[#0F2540] shadow-sm">
            CW
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold tracking-wide text-white">
              CAMEL WORKS OS
            </div>
            <div className="truncate text-[11px] text-slate-300">
              {user.organization_name}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-white text-[#0F2540] shadow-sm"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-3 rounded-lg bg-white/5 px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <ShieldCheck className="h-3.5 w-3.5 text-sky-300" />
              <span className="truncate">{user.name}</span>
            </div>
            <div className="mt-0.5 truncate text-[11px] text-slate-300">
              {ROLE_LABELS[user.role]}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            ログアウト / ユーザー切替
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-[#0F2540] text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-xs font-extrabold text-[#0F2540]">
                  CW
                </div>
                <span className="text-sm font-bold">CAMEL WORKS OS</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1.5 text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium ${
                      active
                        ? "bg-white text-[#0F2540]"
                        : "text-slate-200 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-4">
              <div className="mb-2 text-xs text-slate-300">
                {user.name}（{ROLE_LABELS[user.role]}）
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 py-2 text-xs font-medium text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                ログアウト
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
        {/* Sticky Top Header */}
        <header className="no-print sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="メニューを開く"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#0F2540] sm:text-xl">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-slate-500">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Global Tax Mode Toggle (税抜 / 税込) */}
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold"
              role="group"
              aria-label="税表示切替"
            >
              <button
                type="button"
                id="tax-toggle-excl"
                onClick={() => setIncludeTax(false)}
                className={`rounded-md px-2.5 py-1.5 transition ${
                  !includeTax
                    ? "bg-[#0F2540] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                税抜
              </button>
              <button
                type="button"
                id="tax-toggle-incl"
                onClick={() => setIncludeTax(true)}
                className={`rounded-md px-2.5 py-1.5 transition ${
                  includeTax
                    ? "bg-[#0F2540] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                税込 (10%)
              </button>
            </div>
            {actions}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-7">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation for One-Handed Site Operation */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white lg:hidden">
        {[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[2], NAV_ITEMS[4], NAV_ITEMS[6]].map(
          (item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold ${
                  active ? "text-[#0F2540]" : "text-slate-500"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "text-[#1B3B6F]" : ""}`} />
                <span>{item.shortLabel}</span>
              </Link>
            );
          }
        )}
      </nav>
    </div>
  );
}
