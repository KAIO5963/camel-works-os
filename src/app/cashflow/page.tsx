"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  applyTax,
  calcPaymentDueDate,
  CASHFLOW_STATUS_META,
  formatYen,
  getTodayJst,
  type BankAccount,
  type CashflowEntry,
  type CashflowEntryStatus,
  type CashflowEntryType,
  type CashflowMonthlyRow,
  type FixedCost,
  type Project,
  type Vendor,
} from "@/lib/types";

interface CashflowApiResponse {
  bank: BankAccount;
  fixedCosts: FixedCost[];
  monthlyFixedTotal: number;
  entries: CashflowEntry[];
  monthly: CashflowMonthlyRow[];
  projectSummary: {
    project_id: string;
    project_code: string;
    project_name: string;
    inflow_total: number;
    inflow_settled: number;
    outflow_total: number;
    outflow_settled: number;
    net_cash: number;
  }[];
  summary: {
    currentBalance: number;
    safetyThreshold: number;
    minForecastBalance: number;
    endOf12MonthsBalance: number;
    shortfallMonths: string[];
    warningMonths: string[];
    unpaidOutflowCount: number;
    unpaidOutflowTotal: number;
    uncollectedInflowCount: number;
    uncollectedInflowTotal: number;
  };
  unscheduledOrders: {
    id: string;
    order_number: string;
    project_name: string;
    vendor_name: string;
    title: string;
    order_amount: number;
    payment_terms: string;
  }[];
}

const PAYMENT_TERM_PRESETS = [
  "月末締め翌月末払い",
  "20日締め翌月末払い",
  "月末締め翌々月10日払い",
  "月末締め翌々月末払い",
  "即時・検収後10日以内",
];

export default function CashflowPage() {
  const { user, includeTax, showToast } = useApp();
  const [data, setData] = useState<CashflowApiResponse | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"forecast" | "inflow" | "outflow" | "settings">("forecast");

  // New Entry Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [entryForm, setEntryForm] = useState({
    entry_type: "inflow" as CashflowEntryType,
    project_id: "",
    vendor_id: "",
    counterparty_name: "",
    title: "",
    category: "請負代金（中間金）",
    payment_terms: "月末締め翌月末払い",
    billing_date: getTodayJst(),
    planned_date: calcPaymentDueDate(getTodayJst(), "月末締め翌月末払い"),
    planned_amount: "",
    status: "planned" as CashflowEntryStatus,
    notes: "",
  });

  // Bank edit form
  const [bankForm, setBankForm] = useState({
    bank_name: "",
    branch_name: "",
    current_balance: "0",
    safety_threshold: "15000000",
    as_of_date: getTodayJst(),
  });

  // New fixed cost form
  const [fixedForm, setFixedForm] = useState({
    name: "",
    category: "管理費",
    monthly_amount: "",
    pay_day: "25",
    notes: "",
  });

  // Printable Client Invoice Preview
  const [printInvoice, setPrintInvoice] = useState<CashflowEntry | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes, vRes] = await Promise.all([
        fetch("/api/cashflow?startYm=2026-12&months=12", { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/vendors", { cache: "no-store" }),
      ]);
      if (cRes.ok) {
        const d: CashflowApiResponse = await cRes.json();
        setData(d);
        setBankForm({
          bank_name: d.bank.bank_name,
          branch_name: d.bank.branch_name,
          current_balance: String(d.bank.current_balance),
          safety_threshold: String(d.bank.safety_threshold),
          as_of_date: d.bank.as_of_date || getTodayJst(),
        });
      }
      if (pRes.ok) setProjects((await pRes.json()).projects ?? []);
      if (vRes.ok) setVendors((await vRes.json()).vendors ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) loadAll();
  }, [user, loadAll]);

  const openCreateModal = (type: CashflowEntryType) => {
    const today = getTodayJst();
    const defaultTerms = "月末締め翌月末払い";
    setEntryForm({
      entry_type: type,
      project_id: projects[0]?.id ?? "",
      vendor_id: type === "outflow" ? vendors[0]?.id ?? "" : "",
      counterparty_name:
        type === "inflow"
          ? projects[0]?.client_name ?? ""
          : vendors[0]?.company_name ?? "",
      title: "",
      category: type === "inflow" ? "請負代金（中間金）" : "外注工事費",
      payment_terms: defaultTerms,
      billing_date: today,
      planned_date: calcPaymentDueDate(today, defaultTerms),
      planned_amount: "",
      status: "planned",
      notes: "",
    });
    setModalOpen(true);
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/cashflow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entryForm),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "登録に失敗しました", "error");
      return;
    }
    setModalOpen(false);
    showToast(`${d.entry_number} を登録し、12ヶ月資金繰り表を再計算しました`);
    loadAll();
  };

  const handleSyncOrders = async () => {
    const res = await fetch("/api/cashflow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync_from_orders" }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(`承認済発注書から支払予定 ${d.created} 件を自動生成しました`);
      loadAll();
    }
  };

  const updateEntryStatus = async (entry: CashflowEntry, status: CashflowEntryStatus) => {
    const res = await fetch(`/api/cashflow/${entry.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        actual_date: status === "settled" ? getTodayJst() : null,
        actual_amount: status === "settled" ? entry.planned_amount : null,
      }),
    });
    if (res.ok) {
      showToast(
        status === "settled"
          ? `${entry.entry_number} を実績確定しました（実行予算・追加工事へ連動）`
          : `${entry.entry_number} のステータスを更新しました`
      );
      loadAll();
    }
  };

  const deleteEntry = async (entry: CashflowEntry) => {
    if (!confirm(`${entry.entry_number}「${entry.title}」をゴミ箱へ移動しますか？`)) return;
    const res = await fetch(`/api/cashflow/${entry.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("入出金データをゴミ箱へ移動しました");
      loadAll();
    }
  };

  const saveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/bank-accounts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bankForm),
    });
    if (res.ok) {
      showToast("銀行残高・安全下限ラインを更新し12ヶ月予測を再計算しました");
      loadAll();
    }
  };

  const addFixedCost = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/fixed-costs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fixedForm),
    });
    if (res.ok) {
      setFixedForm({ name: "", category: "管理費", monthly_amount: "", pay_day: "25", notes: "" });
      showToast("固定費を追加しました");
      loadAll();
    }
  };

  const toggleFixed = async (f: FixedCost) => {
    await fetch(`/api/fixed-costs/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: f.active === 0 }),
    });
    loadAll();
  };

  const deleteFixed = async (f: FixedCost) => {
    if (!confirm(`固定費「${f.name}」を削除しますか？`)) return;
    await fetch(`/api/fixed-costs/${f.id}`, { method: "DELETE" });
    showToast("固定費を削除しました");
    loadAll();
  };

  const exportCashflowCsv = () => {
    if (!data) return;
    const header = [
      "年月",
      "期首残高",
      "入金予定",
      "入金実績",
      "工事出金予定",
      "工事出金実績",
      "固定費",
      "月次収支",
      "期末予測残高",
      "資金状態",
    ];
    const rows = data.monthly.map((m) => [
      m.month,
      m.opening_balance,
      m.inflow_planned,
      m.inflow_actual,
      m.outflow_planned,
      m.outflow_actual,
      m.fixed_cost,
      m.net_cashflow,
      m.closing_balance,
      m.is_shortfall ? "資金ショート警戒" : m.is_below_safety ? "安全ライン割れ" : "正常",
    ]);
    const csv =
      "\uFEFF" +
      [header, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `camel-works-cashflow-12m-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("12ヶ月資金繰り表CSVをダウンロードしました");
  };

  const inflows = (data?.entries ?? []).filter((e) => e.entry_type === "inflow");
  const outflows = (data?.entries ?? []).filter((e) => e.entry_type === "outflow");
  const maxBar = data
    ? Math.max(
        ...data.monthly.map((m) =>
          Math.max(m.closing_balance, m.inflow_effective, m.outflow_effective + m.fixed_cost, 1)
        )
      )
    : 1;

  return (
    <AppShell
      title="請求・支払・キャッシュフロー管理"
      subtitle="入金/出金の予定と実績を分離管理 ／ 銀行残高＋固定費から将来12ヶ月の資金残高とショートリスクを自動予測"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportCashflowCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            資金繰りCSV
          </button>
          <button
            id="btn-new-inflow"
            type="button"
            onClick={() => openCreateModal("inflow")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Plus className="h-3.5 w-3.5" />
            請求・入金登録
          </button>
          <button
            id="btn-new-outflow"
            type="button"
            onClick={() => openCreateModal("outflow")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
          >
            <Plus className="h-3.5 w-3.5" />
            支払登録
          </button>
        </div>
      }
    >
      {!data || loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          12ヶ月資金繰りデータを集計中...
        </div>
      ) : (
        <div className="space-y-5">
          {/* Shortfall / Safety Warning Banner */}
          {data.summary.shortfallMonths.length > 0 ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>
                資金ショート警戒：{data.summary.shortfallMonths.join("・")} に期末残高がマイナスになる見込です（最低残高{" "}
                <span className="tabular-nums">{formatYen(data.summary.minForecastBalance, false)}</span>）。入金サイト交渉または融資枠の確保を検討してください。
              </span>
            </div>
          ) : data.summary.warningMonths.length > 0 ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                安全ライン注意：{data.summary.warningMonths.join("・")} に設定安全ライン（
                {formatYen(data.summary.safetyThreshold, false)}）を下回る見込です（最低残高{" "}
                <span className="tabular-nums">{formatYen(data.summary.minForecastBalance, false)}</span>）。
              </span>
            </div>
          ) : null}

          {/* Auto-Sync Banner for Approved POs */}
          {data.unscheduledOrders.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-xs">
              <div className="text-[#0F2540]">
                <span className="font-bold">
                  支払予定が未登録の承認済発注が {data.unscheduledOrders.length} 件あります。
                </span>
                <span className="ml-2 text-slate-600">
                  業者の支払条件（月末締め翌月末払い等）から支払予定日を自動計算して一括計上できます。
                </span>
              </div>
              <button
                type="button"
                onClick={handleSyncOrders}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-1.5 font-semibold text-white hover:bg-[#1B3B6F]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                発注書から支払予定を自動生成
              </button>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>現在銀行残高</span>
                <Landmark className="h-3.5 w-3.5 text-[#1B3B6F]" />
              </div>
              <div className="tabular-nums mt-1.5 text-lg font-bold text-[#0F2540]">
                {formatYen(data.summary.currentBalance, false)}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500">
                {data.bank.bank_name} {data.bank.branch_name}（{data.bank.as_of_date}時点）
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">
                12ヶ月最低予測残高
              </div>
              <div
                className={`tabular-nums mt-1.5 text-lg font-bold ${
                  data.summary.minForecastBalance < 0
                    ? "text-rose-600"
                    : data.summary.minForecastBalance < data.summary.safetyThreshold
                    ? "text-amber-700"
                    : "text-emerald-700"
                }`}
              >
                {formatYen(data.summary.minForecastBalance, false)}
              </div>
              <div className="tabular-nums mt-0.5 text-[10px] text-slate-500">
                安全ライン: {formatYen(data.summary.safetyThreshold, false)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">未回収・入金予定</div>
              <div className="tabular-nums mt-1.5 text-lg font-bold text-emerald-700">
                {formatYen(data.summary.uncollectedInflowTotal, includeTax)}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500">
                {data.summary.uncollectedInflowCount} 件の請求予定・請求済
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">未払・工事出金予定</div>
              <div className="tabular-nums mt-1.5 text-lg font-bold text-rose-600">
                {formatYen(data.summary.unpaidOutflowTotal, includeTax)}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500">
                {data.summary.unpaidOutflowCount} 件の協力業者支払予定
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">月次固定費計</div>
              <div className="tabular-nums mt-1.5 text-lg font-bold text-slate-800">
                {formatYen(data.monthlyFixedTotal, false)}
                <span className="ml-1 text-[10px] font-normal text-slate-500">/月</span>
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500">
                有効 {data.fixedCosts.filter((f) => f.active === 1).length} 項目を自動展開
              </div>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold shadow-xs">
            {(
              [
                ["forecast", "12ヶ月資金繰り表・残高予測"],
                ["inflow", `請求・入金管理 (${inflows.length})`],
                ["outflow", `支払・出金管理 (${outflows.length})`],
                ["settings", "現場別収支・口座・固定費設定"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-lg px-3.5 py-2 transition ${
                  tab === k
                    ? "bg-[#0F2540] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "forecast" && (
            <div className="space-y-5">
              {/* 12-Month Visual Balance Chart */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F2540]">
                      将来12ヶ月 資金残高・入出金推移グラフ
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      各月の入金（青）・出金＋固定費（薄赤）・期末予測残高（緑 / 安全ライン割れは黄・赤）
                    </p>
                  </div>
                  <div className="tabular-nums text-xs font-semibold text-[#0F2540]">
                    12ヶ月後 予測残高:{" "}
                    <span className="text-emerald-700">
                      {formatYen(data.summary.endOf12MonthsBalance, false)}
                    </span>
                  </div>
                </div>
                <div className="overflow-x-auto pb-2">
                  <div className="flex h-48 min-w-[740px] items-end gap-2">
                    {data.monthly.map((m) => {
                      const inH = Math.max(4, Math.round((m.inflow_effective / maxBar) * 145));
                      const outH = Math.max(
                        4,
                        Math.round(((m.outflow_effective + m.fixed_cost) / maxBar) * 145)
                      );
                      const balH = Math.max(
                        6,
                        Math.round((Math.max(0, m.closing_balance) / maxBar) * 145)
                      );
                      return (
                        <div key={m.month} className="flex flex-1 flex-col items-center gap-1.5">
                          <div className="tabular-nums text-[9px] font-bold text-slate-600">
                            {Math.round(m.closing_balance / 10000).toLocaleString("ja-JP")}万
                          </div>
                          <div className="flex items-end gap-1">
                            <div
                              className="w-2.5 rounded-t bg-[#1B3B6F]"
                              style={{ height: `${inH}px` }}
                              title={`入金: ${formatYen(m.inflow_effective, false)}`}
                            />
                            <div
                              className="w-2.5 rounded-t bg-rose-300"
                              style={{ height: `${outH}px` }}
                              title={`出金+固定費: ${formatYen(m.outflow_effective + m.fixed_cost, false)}`}
                            />
                            <div
                              className={`w-3 rounded-t ${
                                m.is_shortfall
                                  ? "bg-rose-600"
                                  : m.is_below_safety
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"
                              }`}
                              style={{ height: `${balH}px` }}
                              title={`期末残高: ${formatYen(m.closing_balance, false)}`}
                            />
                          </div>
                          <span className="tabular-nums text-[10px] font-semibold text-slate-600">
                            {m.month.slice(2)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 12-Month Cashflow Table */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-[#0F2540] text-[11px] font-semibold text-white">
                        <th className="px-4 py-2.5">対象月</th>
                        <th className="px-3 py-2.5 text-right">期首残高</th>
                        <th className="px-3 py-2.5 text-right">入金（予定/実績）</th>
                        <th className="px-3 py-2.5 text-right">工事出金（予定/実績）</th>
                        <th className="px-3 py-2.5 text-right">月次固定費</th>
                        <th className="px-3 py-2.5 text-right">月次収支</th>
                        <th className="px-4 py-2.5 text-right">期末予測残高</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.monthly.map((m) => (
                        <tr
                          key={m.month}
                          className={
                            m.is_shortfall
                              ? "bg-rose-50 font-semibold"
                              : m.is_below_safety
                              ? "bg-amber-50/70"
                              : "hover:bg-slate-50"
                          }
                        >
                          <td className="tabular-nums px-4 py-2.5 font-bold text-[#0F2540]">
                            {m.month}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-right text-slate-600">
                            {formatYen(m.opening_balance, false)}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-right">
                            <div className="font-semibold text-emerald-700">
                              +{formatYen(m.inflow_planned, false)}
                            </div>
                            {m.inflow_actual > 0 && (
                              <div className="text-[10px] text-slate-500">
                                実績: {formatYen(m.inflow_actual, false)}
                              </div>
                            )}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-right">
                            <div className="font-semibold text-rose-600">
                              -{formatYen(m.outflow_planned, false)}
                            </div>
                            {m.outflow_actual > 0 && (
                              <div className="text-[10px] text-slate-500">
                                実績: {formatYen(m.outflow_actual, false)}
                              </div>
                            )}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-right text-slate-600">
                            -{formatYen(m.fixed_cost, false)}
                          </td>
                          <td
                            className={`tabular-nums px-3 py-2.5 text-right font-bold ${
                              m.net_cashflow >= 0 ? "text-emerald-700" : "text-rose-600"
                            }`}
                          >
                            {m.net_cashflow >= 0 ? "+" : ""}
                            {formatYen(m.net_cashflow, false)}
                          </td>
                          <td className="tabular-nums px-4 py-2.5 text-right font-extrabold">
                            <span
                              className={
                                m.is_shortfall
                                  ? "text-rose-700"
                                  : m.is_below_safety
                                  ? "text-amber-800"
                                  : "text-[#0F2540]"
                              }
                            >
                              {formatYen(m.closing_balance, false)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {(tab === "inflow" || tab === "outflow") && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1060px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="px-4 py-3">番号 / 件名 / 現場</th>
                      <th className="px-3 py-3">{tab === "inflow" ? "請求先（施主）" : "支払先（協力業者）"}</th>
                      <th className="px-3 py-3">支払条件 / 予定日</th>
                      <th className="px-3 py-3 text-right">予定金額</th>
                      <th className="px-3 py-3 text-right">実績金額 / 実績日</th>
                      <th className="px-3 py-3">状態</th>
                      <th className="px-4 py-3 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(tab === "inflow" ? inflows : outflows).map((e) => {
                      const st = CASHFLOW_STATUS_META[e.status];
                      return (
                        <tr key={e.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              {e.entry_type === "inflow" ? (
                                <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <ArrowUpRight className="h-3.5 w-3.5 text-rose-500" />
                              )}
                              <span className="tabular-nums rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-[#0F2540]">
                                {e.entry_number}
                              </span>
                              <span className="font-bold text-slate-900">{e.title}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {e.project_code ? `${e.project_code} ${e.project_name}` : "全社共通"} ／ {e.category}
                            </div>
                          </td>
                          <td className="px-3 py-3 font-medium text-slate-800">
                            {e.counterparty_name || e.vendor_name || e.project_client || "—"}
                            {e.vendor_invoice_number && (
                              <div className="tabular-nums text-[10px] text-slate-500">
                                {e.vendor_invoice_number}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="tabular-nums font-semibold text-slate-800">
                              予定日: {e.planned_date}
                            </div>
                            <div className="text-[10px] text-slate-500">{e.payment_terms}</div>
                          </td>
                          <td className="tabular-nums px-3 py-3 text-right font-bold text-[#0F2540]">
                            {formatYen(e.planned_amount, includeTax)}
                          </td>
                          <td className="tabular-nums px-3 py-3 text-right">
                            {e.status === "settled" ? (
                              <>
                                <div className="font-bold text-emerald-700">
                                  {formatYen(e.actual_amount ?? e.planned_amount, includeTax)}
                                </div>
                                <div className="text-[10px] text-slate-500">{e.actual_date}</div>
                              </>
                            ) : (
                              <span className="text-slate-400">未確定</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-semibold ${st.badgeClass}`}
                            >
                              {st.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {e.status === "planned" && (
                                <button
                                  type="button"
                                  onClick={() => updateEntryStatus(e, "billed")}
                                  className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                                >
                                  {e.entry_type === "inflow" ? "請求書発行済" : "請求受領済"}
                                </button>
                              )}
                              {e.status !== "settled" && (
                                <button
                                  type="button"
                                  onClick={() => updateEntryStatus(e, "settled")}
                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {e.entry_type === "inflow" ? "入金確定" : "支払確定"}
                                </button>
                              )}
                              {e.entry_type === "inflow" && (
                                <button
                                  type="button"
                                  onClick={() => setPrintInvoice(e)}
                                  title="御請求書プレビュー・PDF印刷"
                                  className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => deleteEntry(e)}
                                className="rounded-md border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "settings" && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* Project-by-Project Cash P&L */}
              <div className="rounded-xl border border-slate-200 bg-white shadow-xs xl:col-span-12">
                <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5 text-sm font-bold text-[#0F2540]">
                  <Building2 className="h-4 w-4 text-[#1B3B6F]" />
                  現場別キャッシュ収支サマリ
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                        <th className="px-4 py-2.5">現場</th>
                        <th className="px-3 py-2.5 text-right">入金予定/実績合計</th>
                        <th className="px-3 py-2.5 text-right">うち入金済</th>
                        <th className="px-3 py-2.5 text-right">支払予定/実績合計</th>
                        <th className="px-3 py-2.5 text-right">うち支払済</th>
                        <th className="px-4 py-2.5 text-right">現場キャッシュ収支</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.projectSummary.map((ps) => (
                        <tr key={ps.project_id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-semibold text-[#0F2540]">
                            {ps.project_code} {ps.project_name}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-right text-emerald-700">
                            {formatYen(ps.inflow_total, includeTax)}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-right text-slate-600">
                            {formatYen(ps.inflow_settled, includeTax)}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-right text-rose-600">
                            {formatYen(ps.outflow_total, includeTax)}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-right text-slate-600">
                            {formatYen(ps.outflow_settled, includeTax)}
                          </td>
                          <td
                            className={`tabular-nums px-4 py-2.5 text-right font-bold ${
                              ps.net_cash >= 0 ? "text-emerald-700" : "text-rose-600"
                            }`}
                          >
                            {formatYen(ps.net_cash, includeTax)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Bank Account Balance Form */}
              <form
                onSubmit={saveBank}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs xl:col-span-5"
              >
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F2540]">
                  <Landmark className="h-4 w-4 text-[#1B3B6F]" />
                  銀行残高・安全ライン設定
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">銀行名</label>
                    <input
                      value={bankForm.bank_name}
                      onChange={(e) => setBankForm({ ...bankForm, bank_name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">支店名</label>
                    <input
                      value={bankForm.branch_name}
                      onChange={(e) => setBankForm({ ...bankForm, branch_name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">現在残高（円）</label>
                    <input
                      type="number"
                      value={bankForm.current_balance}
                      onChange={(e) => setBankForm({ ...bankForm, current_balance: e.target.value })}
                      className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2 font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">安全下限ライン（円）</label>
                    <input
                      type="number"
                      value={bankForm.safety_threshold}
                      onChange={(e) => setBankForm({ ...bankForm, safety_threshold: e.target.value })}
                      className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block font-semibold text-slate-700">残高基準日</label>
                    <input
                      type="date"
                      value={bankForm.as_of_date}
                      onChange={(e) => setBankForm({ ...bankForm, as_of_date: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-4 py-2 font-semibold text-white hover:bg-[#1B3B6F]"
                >
                  <Save className="h-3.5 w-3.5" />
                  残高・安全ラインを保存
                </button>
              </form>

              {/* Fixed Costs Manager */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs xl:col-span-7">
                <h3 className="mb-3 text-sm font-bold text-[#0F2540]">
                  月次固定費マスタ（合計 {formatYen(data.monthlyFixedTotal, false)} / 月）
                </h3>
                <div className="divide-y divide-slate-100">
                  {data.fixedCosts.map((f) => (
                    <div key={f.id} className="flex items-center justify-between py-2.5">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={f.active === 1}
                          onChange={() => toggleFixed(f)}
                        />
                        <div className={f.active === 0 ? "opacity-50 line-through" : ""}>
                          <div className="font-semibold text-slate-800">{f.name}</div>
                          <div className="text-[10px] text-slate-500">
                            {f.category} ／ 毎月{f.pay_day}日 ／ {f.notes}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-bold text-[#0F2540]">
                          {formatYen(f.monthly_amount, false)}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteFixed(f)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={addFixedCost}
                  className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-200 pt-3 sm:grid-cols-12"
                >
                  <input
                    required
                    value={fixedForm.name}
                    onChange={(e) => setFixedForm({ ...fixedForm, name: e.target.value })}
                    placeholder="固定費名（例：倉庫賃料）"
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 sm:col-span-5"
                  />
                  <input
                    required
                    type="number"
                    value={fixedForm.monthly_amount}
                    onChange={(e) => setFixedForm({ ...fixedForm, monthly_amount: e.target.value })}
                    placeholder="月額（円）"
                    className="tabular-nums rounded-lg border border-slate-300 px-2.5 py-1.5 sm:col-span-3"
                  />
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={fixedForm.pay_day}
                    onChange={(e) => setFixedForm({ ...fixedForm, pay_day: e.target.value })}
                    placeholder="支払日"
                    className="tabular-nums rounded-lg border border-slate-300 px-2.5 py-1.5 sm:col-span-2"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0F2540] px-3 py-1.5 font-semibold text-white hover:bg-[#1B3B6F] sm:col-span-2"
                  >
                    追加
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Inflow/Outflow Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-bold text-[#0F2540]">
                {entryForm.entry_type === "inflow"
                  ? "請求・入金予定の登録"
                  : "協力業者支払予定の登録"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateEntry} className="space-y-3.5 p-6 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">対象現場</label>
                  <select
                    value={entryForm.project_id}
                    onChange={(e) => {
                      const prj = projects.find((p) => p.id === e.target.value);
                      setEntryForm({
                        ...entryForm,
                        project_id: e.target.value,
                        counterparty_name:
                          entryForm.entry_type === "inflow" && prj
                            ? prj.client_name
                            : entryForm.counterparty_name,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="">全社共通</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project_code} {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                {entryForm.entry_type === "outflow" && (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-semibold text-slate-700">協力業者</label>
                    <select
                      value={entryForm.vendor_id}
                      onChange={(e) => {
                        const v = vendors.find((x) => x.id === e.target.value);
                        const terms = v?.payment_terms || entryForm.payment_terms;
                        setEntryForm({
                          ...entryForm,
                          vendor_id: e.target.value,
                          counterparty_name: v?.company_name ?? "",
                          payment_terms: terms,
                          planned_date: calcPaymentDueDate(entryForm.billing_date, terms),
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                    >
                      <option value="">業者を選択...</option>
                      {vendors.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.company_name}（{v.payment_terms}）
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">取引先名称</label>
                  <input
                    required
                    value={entryForm.counterparty_name}
                    onChange={(e) =>
                      setEntryForm({ ...entryForm, counterparty_name: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">件名</label>
                  <input
                    required
                    value={entryForm.title}
                    onChange={(e) => setEntryForm({ ...entryForm, title: e.target.value })}
                    placeholder={
                      entryForm.entry_type === "inflow"
                        ? "例：柏の葉店 中間金請求（30%）"
                        : "例：柏の葉店 内装仕上 出来高支払"
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">支払条件</label>
                  <select
                    value={entryForm.payment_terms}
                    onChange={(e) =>
                      setEntryForm({
                        ...entryForm,
                        payment_terms: e.target.value,
                        planned_date: calcPaymentDueDate(entryForm.billing_date, e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {PAYMENT_TERM_PRESETS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    金額（税抜・円）
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={entryForm.planned_amount}
                    onChange={(e) =>
                      setEntryForm({ ...entryForm, planned_amount: e.target.value })
                    }
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">請求・締基準日</label>
                  <input
                    type="date"
                    value={entryForm.billing_date}
                    onChange={(e) =>
                      setEntryForm({
                        ...entryForm,
                        billing_date: e.target.value,
                        planned_date: calcPaymentDueDate(e.target.value, entryForm.payment_terms),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    入出金予定日（支払条件から自動計算）
                  </label>
                  <input
                    required
                    type="date"
                    value={entryForm.planned_date}
                    onChange={(e) =>
                      setEntryForm({ ...entryForm, planned_date: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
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
                  登録して資金繰りへ反映
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Client Invoice Preview */}
      {printInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
              <span className="text-sm font-bold text-[#0F2540]">
                御請求書プレビュー（{printInvoice.entry_number}）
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
                  onClick={() => setPrintInvoice(null)}
                  className="rounded-lg border border-slate-300 p-1.5 text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-8 text-slate-900">
              <div className="flex items-start justify-between border-b-2 border-[#0F2540] pb-4">
                <div>
                  <h2 className="text-2xl font-bold tracking-widest text-[#0F2540]">
                    御 請 求 書
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">適格請求書（インボイス対応）</p>
                </div>
                <div className="text-right text-xs">
                  <div className="tabular-nums font-bold">請求番号：{printInvoice.entry_number}</div>
                  <div className="tabular-nums">請求日：{printInvoice.billing_date}</div>
                  <div className="tabular-nums">お支払期限：{printInvoice.planned_date}</div>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-6 text-xs">
                <div>
                  <div className="border-b border-slate-400 pb-1 text-base font-bold">
                    {printInvoice.counterparty_name} 御中
                  </div>
                  <p className="mt-3 text-slate-600">
                    下記の通り御請求申し上げます。
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-[#0F2540]">キャメルワークス株式会社</div>
                  <div className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                    <div>代表取締役 佐藤 健一</div>
                    <div className="tabular-nums">適格請求書登録番号：T1040001999999</div>
                    <div>
                      振込先：{data?.bank.bank_name} {data?.bank.branch_name}（{data?.bank.account_type}）
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 rounded-lg border-2 border-[#0F2540] bg-slate-50 px-5 py-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-bold text-[#0F2540]">御請求金額（税込）</span>
                  <span className="tabular-nums text-2xl font-extrabold text-[#0F2540]">
                    {formatYen(applyTax(printInvoice.planned_amount, true), false)} -
                  </span>
                </div>
                <div className="mt-1 flex justify-end gap-4 tabular-nums text-xs text-slate-600">
                  <span>10%対象（税抜）：{formatYen(printInvoice.planned_amount, false)}</span>
                  <span>
                    消費税(10%)：
                    {formatYen(
                      applyTax(printInvoice.planned_amount, true) - printInvoice.planned_amount,
                      false
                    )}
                  </span>
                </div>
              </div>

              <table className="mt-6 w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-3 py-2 text-left">工事名称・項目</th>
                    <th className="border border-slate-300 px-3 py-2 text-center">区分</th>
                    <th className="border border-slate-300 px-3 py-2 text-right">金額（税抜）</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-300 px-3 py-3">
                      <div className="font-bold">{printInvoice.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {printInvoice.project_code} {printInvoice.project_name}
                      </div>
                    </td>
                    <td className="border border-slate-300 px-3 py-3 text-center">
                      {printInvoice.category}
                    </td>
                    <td className="tabular-nums border border-slate-300 px-3 py-3 text-right font-bold">
                      {formatYen(printInvoice.planned_amount, false)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
