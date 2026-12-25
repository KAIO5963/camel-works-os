"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calculator,
  CheckSquare,
  ClipboardList,
  FileSignature,
  MapPin,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  formatPercent,
  formatYen,
  ORDER_APPROVAL_META,
  PROJECT_STATUS_META,
  RFQ_STATUS_META,
  TASK_STATUS_META,
  type OrderApprovalStatus,
  type ProjectStatus,
  type RfqStatus,
  type TaskStatus,
} from "@/lib/types";

interface ProjectDetailData {
  project: {
    id: string;
    project_code: string;
    name: string;
    address: string;
    client_name: string;
    client_contact: string;
    designer_name: string;
    construction_type: string;
    status: ProjectStatus;
    start_date: string;
    end_date: string;
    contract_amount: number;
    manager_name: string | null;
    progress_rate: number;
    notes: string;
  };
  budgets: {
    id: string;
    trade_name: string;
    item_name: string;
    revised_budget: number;
    ordered_amount: number;
    estimated_unordered: number;
    forecast_cost: number;
    budget_overrun: number;
  }[];
  rfqs: {
    id: string;
    trade_name: string;
    vendor_name: string;
    title: string;
    work_start_date: string;
    order_due_date: string;
    quoted_amount: number | null;
    status: RfqStatus;
  }[];
  orders: {
    id: string;
    order_number: string;
    trade_name: string;
    vendor_name: string;
    title: string;
    order_amount: number;
    approval_status: OrderApprovalStatus;
    ack_received: number;
  }[];
  tasks: {
    id: string;
    title: string;
    assignee_name: string | null;
    due_date: string;
    status: TaskStatus;
  }[];
}

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const { user, includeTax } = useApp();
  const [data, setData] = useState<ProjectDetailData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${params.id}`, { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    if (user) loadDetail();
  }, [user, loadDetail]);

  if (loading || !data) {
    return (
      <AppShell title="案件詳細">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          {loading ? "読み込み中..." : "案件が見つかりません。"}
        </div>
      </AppShell>
    );
  }

  const p = data.project;
  const revisedTotal = data.budgets.reduce((s, b) => s + b.revised_budget, 0);
  const orderedTotal = data.budgets.reduce((s, b) => s + b.ordered_amount, 0);
  const forecastTotal = data.budgets.reduce((s, b) => s + b.forecast_cost, 0);
  const profit = p.contract_amount - forecastTotal;
  const margin = p.contract_amount > 0 ? (profit / p.contract_amount) * 100 : 0;
  const st = PROJECT_STATUS_META[p.status] ?? PROJECT_STATUS_META.in_progress;

  return (
    <AppShell
      title={`${p.project_code}｜${p.name}`}
      subtitle={`${p.construction_type} ／ 発注者: ${p.client_name} ／ 担当: ${p.manager_name ?? "—"}`}
      actions={
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          案件一覧に戻る
        </Link>
      }
    >
      <div className="space-y-6">
        {/* Top Metadata + KPI Cards */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between">
              <span className={`rounded border px-2 py-0.5 text-xs font-bold ${st.badgeClass}`}>
                {st.label}
              </span>
              <span className="tabular-nums text-xs font-semibold text-slate-600">
                進捗 {p.progress_rate}%
              </span>
            </div>
            <div className="mt-3 space-y-1.5 text-xs text-slate-700">
              <div className="flex items-start gap-1.5">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>{p.address || "住所未設定"}</span>
              </div>
              <div>工期: {p.start_date} 〜 {p.end_date}</div>
              <div>発注者連絡先: {p.client_contact || "—"}</div>
              <div>設計監理: {p.designer_name || "—"}</div>
            </div>
            {p.notes && (
              <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                {p.notes}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">請負契約金額</div>
              <div className="tabular-nums mt-2 text-lg font-bold text-[#0F2540]">
                {formatYen(p.contract_amount, includeTax)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">変更実行予算</div>
              <div className="tabular-nums mt-2 text-lg font-bold text-slate-800">
                {formatYen(revisedTotal, includeTax)}
              </div>
              <div className="tabular-nums mt-1 text-[11px] text-slate-500">
                発注済 {formatYen(orderedTotal, includeTax)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">最終予測原価</div>
              <div className="tabular-nums mt-2 text-lg font-bold text-slate-900">
                {formatYen(forecastTotal, includeTax)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">最終予測粗利</div>
              <div className="tabular-nums mt-2 text-lg font-bold text-emerald-700">
                {formatYen(profit, includeTax)}
              </div>
              <div className="tabular-nums mt-1 text-xs font-bold text-emerald-700">
                粗利率 {formatPercent(margin)}
              </div>
            </div>
          </div>
        </div>

        {/* Linked Budget Breakdown */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2540]">
              <Calculator className="h-4 w-4 text-[#1B3B6F]" />
              工種別 実行予算・原価（{data.budgets.length}件）
            </div>
            <Link
              href={`/budgets?projectId=${p.id}`}
              className="text-xs font-semibold text-[#1B3B6F] hover:underline"
            >
              Excel直接編集画面で開く →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                  <th className="px-4 py-2">工種 / 明細</th>
                  <th className="px-3 py-2 text-right">変更予算</th>
                  <th className="px-3 py-2 text-right">発注済</th>
                  <th className="px-3 py-2 text-right">未発注見込</th>
                  <th className="px-3 py-2 text-right">最終予測原価</th>
                  <th className="px-4 py-2 text-right">予算超過</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.budgets.map((b) => (
                  <tr key={b.id} className={b.budget_overrun > 0 ? "bg-rose-50/60" : ""}>
                    <td className="px-4 py-2.5">
                      <span className="font-semibold text-slate-800">{b.trade_name}</span>
                      <span className="ml-2 text-slate-500">{b.item_name}</span>
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-right">{formatYen(b.revised_budget, includeTax)}</td>
                    <td className="tabular-nums px-3 py-2.5 text-right">{formatYen(b.ordered_amount, includeTax)}</td>
                    <td className="tabular-nums px-3 py-2.5 text-right">{formatYen(b.estimated_unordered, includeTax)}</td>
                    <td className="tabular-nums px-3 py-2.5 text-right font-semibold">{formatYen(b.forecast_cost, includeTax)}</td>
                    <td className="tabular-nums px-4 py-2.5 text-right font-bold text-rose-600">
                      {b.budget_overrun > 0 ? `+${formatYen(b.budget_overrun, includeTax)}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Orders + RFQs + Tasks */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F2540]">
                <FileSignature className="h-4 w-4 text-[#1B3B6F]" />
                発注一覧（{data.orders.length}件）
              </div>
              <Link href="/orders" className="text-xs font-semibold text-[#1B3B6F] hover:underline">
                発注管理 →
              </Link>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {data.orders.length === 0 ? (
                <div className="p-6 text-center text-slate-500">発注はまだありません。</div>
              ) : (
                data.orders.map((o) => {
                  const stMeta = ORDER_APPROVAL_META[o.approval_status];
                  return (
                    <div key={o.id} className="flex items-center justify-between px-5 py-3">
                      <div>
                        <div className="font-semibold text-slate-800">
                          {o.order_number} {o.vendor_name}
                        </div>
                        <div className="text-[11px] text-slate-500">{o.title}</div>
                      </div>
                      <div className="text-right">
                        <div className="tabular-nums font-bold text-slate-900">
                          {formatYen(o.order_amount, includeTax)}
                        </div>
                        <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${stMeta.badgeClass}`}>
                          {stMeta.label}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <div className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F2540]">
                  <ClipboardList className="h-4 w-4 text-[#1B3B6F]" />
                  見積依頼（{data.rfqs.length}件）
                </div>
                <Link href="/rfqs" className="text-xs font-semibold text-[#1B3B6F] hover:underline">
                  見積依頼 →
                </Link>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {data.rfqs.length === 0 ? (
                  <div className="p-5 text-center text-slate-500">見積依頼はまだありません。</div>
                ) : (
                  data.rfqs.map((r) => (
                    <div key={r.id} className="flex items-center justify-between px-5 py-2.5">
                      <div>
                        <div className="font-semibold text-slate-800">
                          {r.trade_name} / {r.vendor_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          発注期限 {r.order_due_date} ／ 施工開始 {r.work_start_date}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="tabular-nums font-semibold">
                          {formatYen(r.quoted_amount, includeTax)}
                        </div>
                        <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${RFQ_STATUS_META[r.status].badgeClass}`}>
                          {RFQ_STATUS_META[r.status].label}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F2540]">
                  <CheckSquare className="h-4 w-4 text-[#1B3B6F]" />
                  関連タスク（{data.tasks.length}件）
                </div>
                <Link href="/tasks" className="text-xs font-semibold text-[#1B3B6F] hover:underline">
                  タスク管理 →
                </Link>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {data.tasks.length === 0 ? (
                  <div className="p-5 text-center text-slate-500">関連タスクはありません。</div>
                ) : (
                  data.tasks.map((t) => (
                    <div key={t.id} className="flex items-center justify-between px-5 py-2.5">
                      <div>
                        <div className="font-medium text-slate-800">{t.title}</div>
                        <div className="text-[11px] text-slate-500">
                          期限 {t.due_date} ／ 担当 {t.assignee_name ?? "—"}
                        </div>
                      </div>
                      <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${TASK_STATUS_META[t.status].badgeClass}`}>
                        {TASK_STATUS_META[t.status].label}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
