"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, Lock, Mail, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppProvider";

const DEMO_ACCOUNTS = [
  {
    email: "admin@camelworks.jp",
    name: "佐藤 健一",
    roleLabel: "代表取締役（全権限・発注承認可）",
    badge: "管理者",
  },
  {
    email: "manager@camelworks.jp",
    name: "高橋 翔太",
    roleLabel: "現場監督（案件・見積・発注申請・予算編集）",
    badge: "現場監督",
  },
  {
    email: "staff@camelworks.jp",
    name: "鈴木 美咲",
    roleLabel: "施工事務・経理（請書回収・支払管理）",
    badge: "事務・経理",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { refreshAuth, showToast } = useApp();
  const [email, setEmail] = useState("admin@camelworks.jp");
  const [password, setPassword] = useState("camel2026");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submitLogin = async (loginEmail: string, loginPassword: string) => {
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ログインに失敗しました。");
        return;
      }
      await refreshAuth();
      showToast(`${data.user.name} としてログインしました`);
      router.replace("/");
    } catch {
      setError("通信エラーが発生しました。");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitLogin(email, password);
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left Navy Brand Panel */}
      <div className="hidden w-[44%] flex-col justify-between bg-[#0F2540] p-12 text-white lg:flex">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-base font-extrabold text-[#0F2540] shadow">
              CW
            </div>
            <div>
              <div className="text-lg font-bold tracking-wide">CAMEL WORKS OS</div>
              <div className="text-xs text-slate-300">
                施工管理・原価・発注 統合プラットフォーム
              </div>
            </div>
          </div>

          <div className="mt-16 max-w-md">
            <h1 className="text-3xl font-bold leading-snug tracking-tight">
              一度入力した情報を、
              <br />
              すべての管理業務に連動。
            </h1>
            <p className="mt-5 text-sm leading-relaxed text-slate-300">
              案件登録・実行予算・見積依頼（施工日からの自動逆算）・相見積比較・承認制発注・現場タスクを一気通貫で管理。現場監督1人で複数現場を回しながら、リアルタイムに粗利とアラートを把握します。
            </p>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="font-semibold text-white">二重入力・転記ゼロ</div>
              <p className="mt-1 text-slate-300">
                相見積採用→発注書生成→承認→実行予算へ自動集計
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="font-semibold text-white">人間承認ゲート</div>
              <p className="mt-1 text-slate-300">
                発注確定は代表承認制＋全操作を監査ログに記録
              </p>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400">
          Phase 1 基幹システム（SQLite永続化・実動作プロトタイプ）
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex flex-1 flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F2540] text-sm font-extrabold text-white">
              CW
            </div>
            <div>
              <div className="text-base font-bold text-[#0F2540]">CAMEL WORKS OS</div>
              <div className="text-xs text-slate-500">施工管理・経営統合システム</div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-[#0F2540]">ログイン</h2>
              <p className="mt-1 text-xs text-slate-500">
                キャメルワークス株式会社 ワークスペース
              </p>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  メールアドレス
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#1B3B6F] focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]/15"
                    placeholder="admin@camelworks.jp"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  パスワード
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#1B3B6F] focus:outline-none focus:ring-2 focus:ring-[#1B3B6F]/15"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <button
                id="login-submit"
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F2540] py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1B3B6F] disabled:opacity-60"
              >
                <span>{submitting ? "認証中..." : "ログイン"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Demo Quick Switch */}
            <div className="mt-6 border-t border-slate-200 pt-5">
              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <ShieldCheck className="h-3.5 w-3.5 text-[#1B3B6F]" />
                <span>権限別デモアカウントでワンクリックログイン</span>
              </div>
              <div className="space-y-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword("camel2026");
                      submitLogin(acc.email, "camel2026");
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-[#1B3B6F] hover:bg-sky-50/40"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800">
                          {acc.name}
                        </span>
                        <span className="rounded bg-[#0F2540]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F2540]">
                          {acc.badge}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-500">
                        {acc.roleLabel}
                      </div>
                    </div>
                    <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-slate-400">
                ※ 共通初期パスワード: <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-600">camel2026</code>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
