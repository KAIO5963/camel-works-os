"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Download,
  FilePlus2,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  applyTax,
  CHANGE_ORDER_STATUS_META,
  CHANGE_ORDER_STEPS,
  formatPercent,
  formatYen,
  getTodayJst,
  type ChangeOrder,
  type ChangeOrderStatus,
  type Project,
  type TradeCategory,
  type Vendor,
} from "@/lib/types";

const SOURCE_CHANNELS = [
  "現場打合せ",
  "定例打合せ",
  "施主メール要望",
  "設計変更",
  "現場確認・緊急協議",
  "AI議事録抽出（Ph4連携予定）",
];

export default function ChangeOrdersPage() {
  const { user, includeTax, showToast } = useApp();
  const [items, setItems] = useState<ChangeOrder[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [trades, setTrades] = useState<TradeCategory[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);

  const [projectFilter, setProjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [q, setQ] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    project_id: "",
    trade_category_id: "tr_08",
    vendor_id: "",
    title: "",
    reason: "",
    source_channel: "現場打合せ",
    status: "occurred" as ChangeOrderStatus,
    estimated_sales_amount: "",
    estimated_cost_amount: "",
    occurred_date: getTodayJst(),
    notes: "",
  });

  const [printCo, setPrintCo] = useState<ChangeOrder | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (projectFilter !== "all") params.set("projectId", projectFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (q) params.set("q", q);
      const [coRes, pRes, tRes, vRes] = await Promise.all([
        fetch(`/api/change-orders?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/trades", { cache: "no-store" }),
        fetch("/api/vendors", { cache: "no-store" }),
      ]);
      if (coRes.ok) setItems((await coRes.json()).items ?? []);
      if (pRes.ok) setProjects((await pRes.json()).projects ?? []);
      if (tRes.ok) setTrades((await tRes.json()).trades ?? []);
      if (vRes.ok) setVendors((await vRes.json()).vendors ?? []);
    } finally {
      setLoading(false);
    }
  }, [projectFilter, statusFilter, q]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/change-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "登録に失敗しました", "error");
      return;
    }
    setModalOpen(false);
    showToast(`追加変更工事 ${d.change_number} を登録しました`);
    loadData();
  };

  const updateStatus = async (co: ChangeOrder, nextStatus: ChangeOrderStatus) => {
    const res = await fetch(`/api/change-orders/${co.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      showToast(
        `${co.change_number} を「${CHANGE_ORDER_STATUS_META[nextStatus].label}」へ更新しました`
      );
      loadData();
    }
  };

  const syncToBudget = async (co: ChangeOrder) => {
    const salesInput = prompt(
      `施主承認された売上金額（税抜・円）を確認してください：\n※ 案件の請負契約額および変更実行予算へ自動加算されます。`,
      String(co.approved_sales_amount ?? co.estimated_sales_amount)
    );
    if (salesInput === null) return;
    const res = await fetch(`/api/change-orders/${co.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "sync_to_budget",
        approved_sales_amount: salesInput,
        estimated_cost_amount: co.estimated_cost_amount,
      }),
    });
    if (res.ok) {
      showToast(
        `${co.change_number} を施主承認確定し、契約金額＆変更実行予算へ自動連動しました`
      );
      loadData();
    }
  };

  const syncToInvoice = async (co: ChangeOrder) => {
    if (
      !confirm(
        `${co.change_number}「${co.title}」（${formatYen(
          co.approved_sales_amount ?? co.estimated_sales_amount,
          includeTax
        )}）の請求書を自動作成し、資金繰り表（入金予定）へ連動しますか？`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/change-orders/${co.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync_to_invoice" }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "請求連動に失敗しました", "error");
      return;
    }
    showToast(`請求書 ${d.entry_number} を自動生成し資金繰り表へ連動しました`);
    loadData();
  };

  const handleDelete = async (co: ChangeOrder) => {
    if (!confirm(`追加変更工事 ${co.change_number} をゴミ箱へ移動しますか？`)) return;
    const res = await fetch(`/api/change-orders/${co.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("追加変更工事をゴミ箱へ移動しました");
      loadData();
    }
  };

  const exportCsv = () => {
    const header = [
      "変更番号",
      "案件番号",
      "現場名",
      "工種",
      "件名",
      "ステータス",
      "見込売上(税抜)",
      "承認売上(税抜)",
      "見込原価(税抜)",
      "粗利(税抜)",
      "発生日",
      "発生経路",
      "予算連動",
      "請求連動",
    ];
    const rows = items.map((c) => {
      const sales = c.approved_sales_amount ?? c.estimated_sales_amount;
      return [
        c.change_number,
        c.project_code ?? "",
        c.project_name ?? "",
        c.trade_name ?? "",
        c.title,
        CHANGE_ORDER_STATUS_META[c.status].label,
        c.estimated_sales_amount,
        c.approved_sales_amount ?? "",
        c.estimated_cost_amount,
        sales - c.estimated_cost_amount,
        c.occurred_date,
        c.source_channel,
        c.budget_synced ? "済" : "未",
        c.invoice_synced ? "済" : "未",
      ];
    });
    const csv =
      "\uFEFF" +
      [header, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `camel-works-change-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("追加変更工事一覧CSVをダウンロードしました");
  };

  const unbilledDone = items.filter((i) => i.status === "work_done" && !i.invoice_synced);
  const totalSales = items.reduce(
    (s, i) => s + (i.approved_sales_amount ?? i.estimated_sales_amount),
    0
  );
  const totalCost = items.reduce((s, i) => s + i.estimated_cost_amount, 0);
  const totalProfit = totalSales - totalCost;

  return (
    <AppShell
      title="追加変更工事管理（9段階ワークフロー）"
      subtitle="発生→確認→見積→施主承認→発注→施工→請求→入金完了まで追跡し、請求漏れをゼロ化"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            CSV出力
          </button>
          <button
            id="btn-new-co"
            type="button"
            onClick={() => {
              setForm({
                project_id: projects[0]?.id ?? "",
                trade_category_id: "tr_08",
                vendor_id: "",
                title: "",
                reason: "",
                source_channel: "現場打合せ",
                status: "occurred",
                estimated_sales_amount: "",
                estimated_cost_amount: "",
                occurred_date: getTodayJst(),
                notes: "",
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
          >
            <Plus className="h-4 w-4" />
            追加変更工事を登録
          </button>
        </div>
      }
    >
      {/* Unbilled Alert Banner */}
      {unbilledDone.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              請求漏れ警告：施工完了済・未請求の追加変更工事が {unbilledDone.length} 件（合計{" "}
              <span className="tabular-nums">
                {formatYen(
                  unbilledDone.reduce(
                    (s, i) => s + (i.approved_sales_amount ?? i.estimated_sales_amount),
                    0
                  ),
                  includeTax
                )}
              </span>
              ）あります。「請求書自動作成」から資金繰りへ計上してください。
            </span>
          </div>
        </div>
      )}

      {/* 9-Step Pipeline Strip */}
      <div className="mb-5 overflow-x-auto pb-1">
        <div className="grid min-w-[900px] grid-cols-9 gap-1.5">
          {CHANGE_ORDER_STEPS.map((st) => {
            const meta = CHANGE_ORDER_STATUS_META[st];
            const count = items.filter((i) => i.status === st).length;
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(active ? "all" : st)}
                className={`rounded-xl border p-2.5 text-left transition ${
                  active
                    ? "border-[#0F2540] bg-[#0F2540] text-white shadow-sm"
                    : "border-slate-200 bg-white hover:border-[#1B3B6F]/40"
                }`}
              >
                <div
                  className={`text-[10px] font-bold ${
                    active ? "text-sky-200" : "text-slate-400"
                  }`}
                >
                  STEP {meta.step}
                </div>
                <div className="mt-0.5 truncate text-[11px] font-bold">
                  {meta.shortLabel}
                </div>
                <div
                  className={`tabular-nums mt-1 text-lg font-extrabold ${
                    active
                      ? "text-white"
                      : count > 0
                      ? "text-[#0F2540]"
                      : "text-slate-300"
                  }`}
                >
                  {count}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters & Financial Summary */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="all">すべての現場</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_code} {p.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="all">すべてのステータス（9段階）</option>
            {CHANGE_ORDER_STEPS.map((st) => (
              <option key={st} value={st}>
                {CHANGE_ORDER_STATUS_META[st].label}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="番号・件名・理由で検索..."
              className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <span className="text-slate-500">追加売上計:</span>{" "}
            <span className="tabular-nums font-bold text-[#0F2540]">
              {formatYen(totalSales, includeTax)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">追加原価計:</span>{" "}
            <span className="tabular-nums font-bold text-slate-700">
              {formatYen(totalCost, includeTax)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">追加粗利計:</span>{" "}
            <span className="tabular-nums font-bold text-emerald-700">
              {formatYen(totalProfit, includeTax)} (
              {formatPercent(totalSales > 0 ? (totalProfit / totalSales) * 100 : 0)})
            </span>
          </div>
        </div>
      </div>

      {/* Change Orders List */}
      <div className="space-y-3">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            読み込み中...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
            該当する追加変更工事はありません。
          </div>
        ) : (
          items.map((co) => {
            const meta = CHANGE_ORDER_STATUS_META[co.status];
            const idx = CHANGE_ORDER_STEPS.indexOf(co.status);
            const nextStep =
              idx >= 0 && idx < CHANGE_ORDER_STEPS.length - 1
                ? CHANGE_ORDER_STEPS[idx + 1]
                : null;
            const sales = co.approved_sales_amount ?? co.estimated_sales_amount;
            const profit = sales - co.estimated_cost_amount;
            const margin = sales > 0 ? (profit / sales) * 100 : 0;

            return (
              <div
                key={co.id}
                className={`rounded-xl border bg-white p-4 shadow-xs ${
                  co.status === "work_done" && !co.invoice_synced
                    ? "border-rose-300 bg-rose-50/25"
                    : "border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums rounded bg-[#0F2540] px-2 py-0.5 text-[10px] font-bold text-white">
                        {co.change_number}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        {co.source_channel}
                      </span>
                      {co.budget_synced === 1 && (
                        <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
                          契約・予算反映済
                        </span>
                      )}
                      {co.invoice_synced === 1 && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          請求・資金繰り連動済
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-[#0F2540]">{co.title}</h3>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {co.project_code} {co.project_name}
                      {co.trade_name ? ` ／ ${co.trade_name}` : ""}
                      {co.vendor_name ? ` ／ 業者: ${co.vendor_name}` : ""}
                      {` ／ 発生日: ${co.occurred_date}`}
                    </div>
                    {co.reason && (
                      <p className="mt-1.5 text-xs text-slate-500">経緯: {co.reason}</p>
                    )}
                  </div>

                  {/* Financial Box */}
                  <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-right text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500">
                        {co.approved_sales_amount !== null ? "承認売上" : "見込売上"}
                      </div>
                      <div className="tabular-nums font-bold text-[#0F2540]">
                        {formatYen(sales, includeTax)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">見込原価</div>
                      <div className="tabular-nums font-semibold text-slate-700">
                        {formatYen(co.estimated_cost_amount, includeTax)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">粗利（率）</div>
                      <div className="tabular-nums font-bold text-emerald-700">
                        {formatYen(profit, includeTax)}
                        <span className="ml-0.5 text-[10px]">({formatPercent(margin)})</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progress Bar + Action Controls */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2">
                    <select
                      value={co.status}
                      onChange={(e) =>
                        updateStatus(co, e.target.value as ChangeOrderStatus)
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700"
                    >
                      {CHANGE_ORDER_STEPS.map((st) => (
                        <option key={st} value={st}>
                          {CHANGE_ORDER_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                    {nextStep && (
                      <button
                        type="button"
                        onClick={() => updateStatus(co, nextStep)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F2540] hover:bg-slate-50"
                      >
                        <span>次へ：{CHANGE_ORDER_STATUS_META[nextStep].shortLabel}</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {co.budget_synced === 0 && (
                      <button
                        type="button"
                        onClick={() => syncToBudget(co)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1B3B6F] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0F2540]"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                        施主承認→予算・契約へ反映
                      </button>
                    )}
                    {co.invoice_synced === 0 && idx >= 4 && (
                      <button
                        type="button"
                        onClick={() => syncToInvoice(co)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        請求書自動作成→資金繰りへ連動
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPrintCo(co)}
                      title="追加変更見積・承諾書プレビュー"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(co)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create Change Order Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <FilePlus2 className="h-5 w-5 text-[#1B3B6F]" />
                <h2 className="text-base font-bold text-[#0F2540]">
                  追加変更工事の登録（自動採番）
                </h2>
              </div>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5 p-6 text-xs">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">対象現場</label>
                  <select
                    required
                    value={form.project_id}
                    onChange={(e) => setForm({ ...form, project_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project_code} {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    追加変更工事の件名 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="例：レジカウンター背面の間接照明追加工事"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">対象工種</label>
                  <select
                    value={form.trade_category_id}
                    onChange={(e) => setForm({ ...form, trade_category_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {trades.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">担当協力業者</label>
                  <select
                    value={form.vendor_id}
                    onChange={(e) => setForm({ ...form, vendor_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="">未定</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.company_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    見込売上金額（税抜・円）
                  </label>
                  <input
                    required
                    type="number"
                    value={form.estimated_sales_amount}
                    onChange={(e) =>
                      setForm({ ...form, estimated_sales_amount: e.target.value })
                    }
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    見込原価（税抜・円）
                  </label>
                  <input
                    required
                    type="number"
                    value={form.estimated_cost_amount}
                    onChange={(e) =>
                      setForm({ ...form, estimated_cost_amount: e.target.value })
                    }
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">発生経路</label>
                  <select
                    value={form.source_channel}
                    onChange={(e) => setForm({ ...form, source_channel: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {SOURCE_CHANNELS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">発生日</label>
                  <input
                    type="date"
                    value={form.occurred_date}
                    onChange={(e) => setForm({ ...form, occurred_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">発生理由・経緯</label>
                  <textarea
                    rows={2}
                    value={form.reason}
                    onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F2540] px-5 py-2 font-semibold text-white hover:bg-[#1B3B6F]"
                >
                  追加変更工事を登録
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Change Order Quote / Client Approval Document */}
      {printCo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
              <span className="text-sm font-bold text-[#0F2540]">
                追加変更工事 御見積・承諾書（{printCo.change_number}）
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  印刷 / PDF保存
                </button>
                <button
                  type="button"
                  onClick={() => setPrintCo(null)}
                  className="rounded-lg border border-slate-300 p-1.5 text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-8 text-slate-900">
              <div className="flex items-start justify-between border-b-2 border-[#0F2540] pb-4">
                <div>
                  <h2 className="text-xl font-bold tracking-wider text-[#0F2540]">
                    追加変更工事 御見積書兼承諾書
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    本追加変更工事の内容および金額をご確認のうえ、ご承認署名をお願いいたします。
                  </p>
                </div>
                <div className="text-right text-xs">
                  <div className="tabular-nums font-bold">変更番号：{printCo.change_number}</div>
                  <div className="tabular-nums">発生日：{printCo.occurred_date}</div>
                </div>
              </div>

              <div className="mt-5 text-sm font-bold">
                {printCo.project_client || "発注者"} 御中
              </div>
              <div className="mt-1 text-xs text-slate-600">
                対象工事：{printCo.project_code} {printCo.project_name}
              </div>

              <div className="mt-5 rounded-lg border-2 border-[#0F2540] bg-slate-50 px-5 py-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-bold text-[#0F2540]">追加変更工事金額（税込）</span>
                  <span className="tabular-nums text-2xl font-extrabold text-[#0F2540]">
                    {formatYen(
                      applyTax(
                        printCo.approved_sales_amount ?? printCo.estimated_sales_amount,
                        true
                      ),
                      false
                    )}{" "}
                    -
                  </span>
                </div>
                <div className="mt-1 text-right tabular-nums text-xs text-slate-600">
                  （税抜：{formatYen(printCo.approved_sales_amount ?? printCo.estimated_sales_amount, false)}）
                </div>
              </div>

              <table className="mt-5 w-full border-collapse border border-slate-300 text-xs">
                <tbody>
                  <tr>
                    <th className="w-36 border border-slate-300 bg-slate-100 px-3 py-2 text-left">
                      変更件名
                    </th>
                    <td className="border border-slate-300 px-3 py-2 font-bold">{printCo.title}</td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left">
                      対象工種
                    </th>
                    <td className="border border-slate-300 px-3 py-2">{printCo.trade_name || "一式"}</td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-100 px-3 py-2 text-left">
                      変更理由・経緯
                    </th>
                    <td className="border border-slate-300 px-3 py-2">{printCo.reason || "—"}</td>
                  </tr>
                </tbody>
              </table>

              <div className="mt-8 grid grid-cols-2 gap-6 text-xs">
                <div className="rounded-lg border border-slate-300 p-4">
                  <div className="font-bold text-slate-700">施工会社（受注者）</div>
                  <div className="mt-2 font-bold text-[#0F2540]">キャメルワークス株式会社</div>
                  <div className="mt-1 text-slate-600">代表取締役 佐藤 健一</div>
                </div>
                <div className="rounded-lg border border-slate-400 p-4">
                  <div className="font-bold text-slate-700">発注者 ご承諾署名欄</div>
                  <div className="mt-3 text-slate-500">ご承諾日：　　　年　　月　　日</div>
                  <div className="mt-4 border-b border-slate-300 pb-1 text-slate-500">
                    ご署名・ご捺印：
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
