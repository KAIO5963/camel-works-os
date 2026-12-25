"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Circle,
  ClipboardList,
  FileSignature,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  formatPercent,
  formatYen,
  PROJECT_STATUS_META,
  RFQ_STATUS_META,
  type ProjectStatus,
  type RfqStatus,
} from "@/lib/types";

interface DashboardResponse {
  today: string;
  kpis: {
    activeProjectsCount: number;
    totalProjectsCount: number;
    totalContract: number;
    totalForecastCost: number;
    totalForecastProfit: number;
    avgMargin: number;
    totalOrdered: number;
    totalUnordered: number;
    overdueTasksCount: number;
    todayTasksCount: number;
    uncollectedRfqsCount: number;
    pendingOrdersCount: number;
    missingAckCount: number;
    overrunCount: number;
  };
  projects: {
    id: string;
    project_code: string;
    name: string;
    client_name: string;
    construction_type: string;
    status: ProjectStatus;
    start_date: string;
    end_date: string;
    contract_amount: number;
    progress_rate: number;
    manager_name: string | null;
    revised_budget_total: number;
    ordered_total: number;
    unordered_total: number;
    forecast_cost: number;
    forecast_profit: number;
    forecast_margin: number;
    budget_overrun: number;
  }[];
  overdueTasks: {
    id: string;
    project_name: string | null;
    assignee_name: string | null;
    title: string;
    category: string;
    priority: string;
    due_date: string;
  }[];
  todayTasks: {
    id: string;
    project_name: string | null;
    assignee_name: string | null;
    title: string;
    category: string;
    priority: string;
    due_date: string;
  }[];
  upcomingOrdersSchedule: {
    id: string;
    project_name: string;
    trade_name: string;
    vendor_name: string;
    work_start_date: string;
    quote_due_date: string;
    order_due_date: string;
    status: RfqStatus;
    quoted_amount: number | null;
  }[];
  alerts: {
    id: string;
    severity: "critical" | "warning" | "info";
    category: string;
    title: string;
    detail: string;
    href: string;
  }[];
  monthlyOutlook: {
    month: string;
    revenue: number;
    outflow: number;
    balance: number;
  }[];
}

export default function DashboardPage() {
  const { user, includeTax, showToast } = useApp();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  const completeTask = async (taskId: string, title: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "done" }),
    });
    if (res.ok) {
      showToast(`タスク「${title}」を完了しました`);
      loadData();
    }
  };

  const maxMonthlyVal = data
    ? Math.max(...data.monthlyOutlook.map((m) => Math.max(m.revenue, m.balance)), 1)
    : 1;

  return (
    <AppShell
      title="経営・現場 統合ダッシュボード"
      subtitle={
        data
          ? `基準日: ${data.today} ／ 全現場の進捗・予測粗利・発注予定・アラートをリアルタイム集計`
          : "リアルタイム集計を読み込み中..."
      }
      actions={
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          最新集計
        </button>
      }
    >
      {!data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Primary KPI Strip */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>進行中現場 / 総請負金額</span>
                <Building2 className="h-4 w-4 text-[#1B3B6F]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="tabular-nums text-2xl font-bold text-[#0F2540]">
                  {formatYen(data.kpis.totalContract, includeTax)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>稼働中 {data.kpis.activeProjectsCount} 現場（全 {data.kpis.totalProjectsCount} 件）</span>
                <Link href="/projects" className="font-semibold text-[#1B3B6F] hover:underline">
                  案件一覧 →
                </Link>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>全社 最終予測粗利益・粗利率</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="tabular-nums text-2xl font-bold text-emerald-700">
                  {formatYen(data.kpis.totalForecastProfit, includeTax)}
                </span>
                <span className="tabular-nums rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                  {formatPercent(data.kpis.avgMargin)}
                </span>
              </div>
              <div className="mt-2 text-xs text-slate-500">
                予測原価: <span className="tabular-nums font-medium text-slate-700">{formatYen(data.kpis.totalForecastCost, includeTax)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>発注承認待ち / 請書未回収</span>
                <FileSignature className="h-4 w-4 text-amber-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="tabular-nums text-2xl font-bold text-[#0F2540]">
                  {data.kpis.pendingOrdersCount}
                  <span className="ml-1 text-xs font-medium text-slate-500">件承認待ち</span>
                </span>
                <span className="tabular-nums text-sm font-semibold text-amber-700">
                  請書未回収 {data.kpis.missingAckCount}件
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>未回収見積 {data.kpis.uncollectedRfqsCount} 件</span>
                <Link href="/orders" className="font-semibold text-[#1B3B6F] hover:underline">
                  発注管理 →
                </Link>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>要対応アラート（予算・期限）</span>
                <AlertTriangle
                  className={`h-4 w-4 ${
                    data.kpis.overrunCount + data.kpis.overdueTasksCount > 0
                      ? "text-rose-600"
                      : "text-emerald-600"
                  }`}
                />
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <span
                  className={`tabular-nums text-2xl font-bold ${
                    data.kpis.overrunCount + data.kpis.overdueTasksCount > 0
                      ? "text-rose-600"
                      : "text-emerald-700"
                  }`}
                >
                  {data.kpis.overrunCount + data.kpis.overdueTasksCount}
                  <span className="ml-1 text-xs font-medium text-slate-500">件の重要警告</span>
                </span>
              </div>
              <div className="mt-2 text-xs text-slate-500">
                予算超過 {data.kpis.overrunCount}件 ／ 期限超過タスク {data.kpis.overdueTasksCount}件 ／ 本日 {data.kpis.todayTasksCount}件
              </div>
            </div>
          </section>

          {/* Alerts + Today/Overdue Tasks */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Unified Alerts Panel */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs xl:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  <h2 className="text-sm font-bold text-[#0F2540]">
                    経営・現場アラート一覧（{data.alerts.length}件）
                  </h2>
                </div>
                <span className="text-[11px] text-slate-500">
                  予算超過・期限超過・承認待ち・請書未回収を自動検知
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {data.alerts.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    現在対応が必要なアラートはありません。
                  </div>
                ) : (
                  data.alerts.slice(0, 7).map((alert) => (
                    <Link
                      key={alert.id}
                      href={alert.href}
                      className="flex items-start justify-between gap-3 px-5 py-3 transition hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                              alert.severity === "critical"
                                ? "border-rose-200 bg-rose-50 text-rose-700"
                                : alert.severity === "warning"
                                ? "border-amber-200 bg-amber-50 text-amber-800"
                                : "border-sky-200 bg-sky-50 text-sky-800"
                            }`}
                          >
                            {alert.category}
                          </span>
                          <span className="truncate text-xs font-bold text-slate-800">
                            {alert.title}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{alert.detail}</p>
                      </div>
                      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                    </Link>
                  ))
                )}
              </div>
            </div>

            {/* One-tap Actionable Tasks (Overdue + Today) */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs xl:col-span-5">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-[#1B3B6F]" />
                  <h2 className="text-sm font-bold text-[#0F2540]">
                    期限超過・本日のタスク
                  </h2>
                </div>
                <Link
                  href="/tasks"
                  className="text-xs font-semibold text-[#1B3B6F] hover:underline"
                >
                  すべて表示 →
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {[...data.overdueTasks, ...data.todayTasks].length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    本日・期限超過の未完了タスクはありません。
                  </div>
                ) : (
                  [...data.overdueTasks, ...data.todayTasks].map((task) => {
                    const isOverdue = task.due_date < data.today;
                    return (
                      <div
                        key={task.id}
                        className="flex items-start gap-3 px-5 py-3 transition hover:bg-slate-50"
                      >
                        <button
                          type="button"
                          onClick={() => completeTask(task.id, task.title)}
                          title="クリックで完了"
                          className="mt-0.5 shrink-0 text-slate-400 transition hover:text-emerald-600"
                        >
                          <Circle className="h-5 w-5" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                isOverdue
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-sky-100 text-sky-800"
                              }`}
                            >
                              {isOverdue ? `超過 ${task.due_date}` : "本日"}
                            </span>
                            <span className="truncate text-[11px] text-slate-500">
                              {task.project_name ?? "全社共通"}
                            </span>
                          </div>
                          <div className="mt-1 text-xs font-semibold text-slate-800">
                            {task.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            担当: {task.assignee_name ?? "未割当"} ／ {task.category}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </section>

          {/* All Projects Progress & Profit Table */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#0F2540]">
                  全現場 進捗・実行予算・予測粗利益一覧
                </h2>
                <p className="text-[11px] text-slate-500">
                  承認済発注額＋未発注見込から最終予測原価・粗利を自動計算
                </p>
              </div>
              <Link
                href="/budgets"
                className="text-xs font-semibold text-[#1B3B6F] hover:underline"
              >
                実行予算テーブルを開く →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="px-4 py-2.5">案件番号 / 工事名称</th>
                    <th className="px-3 py-2.5">ステータス</th>
                    <th className="px-3 py-2.5">工期・進捗</th>
                    <th className="px-3 py-2.5 text-right">請負金額</th>
                    <th className="px-3 py-2.5 text-right">変更実行予算</th>
                    <th className="px-3 py-2.5 text-right">発注済金額</th>
                    <th className="px-3 py-2.5 text-right">最終予測原価</th>
                    <th className="px-3 py-2.5 text-right">最終予測粗利</th>
                    <th className="px-4 py-2.5 text-right">粗利率</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.projects.map((p) => {
                    const st = PROJECT_STATUS_META[p.status] ?? PROJECT_STATUS_META.in_progress;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <Link
                            href={`/projects/${p.id}`}
                            className="font-bold text-[#0F2540] hover:text-[#1B3B6F] hover:underline"
                          >
                            {p.name}
                          </Link>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {p.project_code} ／ {p.client_name} ／ 担当: {p.manager_name ?? "—"}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${st.badgeClass}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="tabular-nums text-[11px] text-slate-600">
                            {p.start_date} 〜 {p.end_date}
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-[#1B3B6F]"
                                style={{ width: `${p.progress_rate}%` }}
                              />
                            </div>
                            <span className="tabular-nums text-[11px] font-semibold text-slate-700">
                              {p.progress_rate}%
                            </span>
                          </div>
                        </td>
                        <td className="tabular-nums px-3 py-3 text-right font-semibold text-slate-800">
                          {formatYen(p.contract_amount, includeTax)}
                        </td>
                        <td className="tabular-nums px-3 py-3 text-right text-slate-700">
                          {formatYen(p.revised_budget_total, includeTax)}
                        </td>
                        <td className="tabular-nums px-3 py-3 text-right text-slate-700">
                          {formatYen(p.ordered_total, includeTax)}
                        </td>
                        <td className="tabular-nums px-3 py-3 text-right font-medium">
                          <span
                            className={
                              p.budget_overrun > 0 ? "font-bold text-rose-600" : "text-slate-800"
                            }
                          >
                            {formatYen(p.forecast_cost, includeTax)}
                          </span>
                          {p.budget_overrun > 0 && (
                            <div className="text-[10px] font-bold text-rose-600">
                              超過 +{formatYen(p.budget_overrun, includeTax)}
                            </div>
                          )}
                        </td>
                        <td className="tabular-nums px-3 py-3 text-right font-bold text-emerald-700">
                          {formatYen(p.forecast_profit, includeTax)}
                        </td>
                        <td className="tabular-nums px-4 py-3 text-right">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-[11px] font-bold ${
                              p.forecast_margin < 15
                                ? "bg-rose-50 text-rose-700"
                                : p.forecast_margin < 20
                                ? "bg-amber-50 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {formatPercent(p.forecast_margin)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bottom Grid: Upcoming Order Reverse Schedule + Monthly Cash/Revenue Preview */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs xl:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-[#1B3B6F]" />
                  <h2 className="text-sm font-bold text-[#0F2540]">
                    直近の見積・発注予定（施工開始日から自動逆算）
                  </h2>
                </div>
                <Link
                  href="/rfqs"
                  className="text-xs font-semibold text-[#1B3B6F] hover:underline"
                >
                  見積依頼・相見積 →
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                      <th className="px-4 py-2">案件 / 工種</th>
                      <th className="px-3 py-2">協力業者</th>
                      <th className="px-3 py-2">発注期限</th>
                      <th className="px-3 py-2">施工開始</th>
                      <th className="px-4 py-2">状態</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.upcomingOrdersSchedule.map((item) => {
                      const st = RFQ_STATUS_META[item.status] ?? RFQ_STATUS_META.requested;
                      const urgent = item.order_due_date <= data.today;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-slate-800">{item.trade_name}</div>
                            <div className="truncate text-[11px] text-slate-500">
                              {item.project_name}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">{item.vendor_name}</td>
                          <td className="tabular-nums px-3 py-2.5">
                            <span
                              className={
                                urgent ? "font-bold text-rose-600" : "font-medium text-slate-800"
                              }
                            >
                              {item.order_due_date}
                            </span>
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-slate-600">
                            {item.work_start_date}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${st.badgeClass}`}
                            >
                              {st.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#0F2540]">
                    月別入出金・資金残高予測（直近6ヶ月）
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    銀行残高・入出金・固定費からリアルタイム計算
                  </p>
                </div>
                <Link
                  href="/cashflow"
                  className="text-xs font-semibold text-[#1B3B6F] hover:underline"
                >
                  12ヶ月資金繰り →
                </Link>
              </div>

              <div className="mt-5 flex h-44 items-end gap-3">
                {data.monthlyOutlook.map((m) => {
                  const revH = Math.max(8, Math.round((Math.max(0, m.revenue) / maxMonthlyVal) * 140));
                  const balH = Math.max(8, Math.round((Math.max(0, m.balance) / maxMonthlyVal) * 140));
                  const isWarn = (m as { is_below_safety?: boolean }).is_below_safety;
                  return (
                    <div key={m.month} className="flex flex-1 flex-col items-center gap-1.5">
                      <div className="flex w-full items-end justify-center gap-1">
                        <div
                          className="w-3.5 rounded-t bg-[#1B3B6F] transition-all"
                          style={{ height: `${revH}px` }}
                          title={`入金予測: ${formatYen(m.revenue, includeTax)}`}
                        />
                        <div
                          className={`w-3.5 rounded-t transition-all ${
                            isWarn ? "bg-amber-500" : "bg-emerald-500/80"
                          }`}
                          style={{ height: `${balH}px` }}
                          title={`月末資金残高予測: ${formatYen(m.balance, false)}`}
                        />
                      </div>
                      <span className="tabular-nums text-[10px] font-medium text-slate-500">
                        {m.month.slice(5)}月
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-600">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#1B3B6F]" />
                    月別入金予測
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500/80" />
                    月末資金残高
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  DBリアルタイム連動
                </span>
              </div>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
