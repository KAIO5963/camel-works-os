"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ClipboardPaste,
  Download,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  formatPercent,
  formatYen,
  type BudgetItem,
  type Project,
  type TradeCategory,
} from "@/lib/types";

type EditableField =
  | "contract_allocation"
  | "initial_budget"
  | "revised_budget"
  | "estimated_unordered"
  | "billed_amount"
  | "paid_amount"
  | "notes";

function BudgetsContent() {
  const searchParams = useSearchParams();
  const initialProjectId = searchParams.get("projectId") || "all";
  const { user, includeTax, showToast } = useApp();

  const [items, setItems] = useState<BudgetItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [trades, setTrades] = useState<TradeCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [tradeFilter, setTradeFilter] = useState("all");
  const [overrunOnly, setOverrunOnly] = useState(false);
  const [q, setQ] = useState("");

  // Excel-like inline cell editor state
  const [editingCell, setEditingCell] = useState<{
    id: string;
    field: EditableField;
    value: string;
  } | null>(null);

  // Add row modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newRow, setNewRow] = useState({
    project_id: "",
    trade_category_id: "tr_08",
    item_name: "",
    contract_allocation: "0",
    initial_budget: "0",
    revised_budget: "",
    estimated_unordered: "",
    notes: "",
  });

  // Excel TSV Bulk Paste modal
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteProjectId, setPasteProjectId] = useState("");
  const [pasteText, setPasteText] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (projectFilter !== "all") params.set("projectId", projectFilter);
      if (tradeFilter !== "all") params.set("tradeId", tradeFilter);
      if (overrunOnly) params.set("overrunOnly", "true");
      if (q) params.set("q", q);

      const [bRes, pRes, tRes] = await Promise.all([
        fetch(`/api/budgets?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/trades", { cache: "no-store" }),
      ]);
      if (bRes.ok) {
        const bd = await bRes.json();
        setItems(bd.items ?? []);
      }
      if (pRes.ok) {
        const pd = await pRes.json();
        setProjects(pd.projects ?? []);
      }
      if (tRes.ok) {
        const td = await tRes.json();
        setTrades(td.trades ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [projectFilter, tradeFilter, overrunOnly, q]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  const startCellEdit = (item: BudgetItem, field: EditableField) => {
    setEditingCell({
      id: item.id,
      field,
      value: String(item[field] ?? ""),
    });
  };

  const commitCellEdit = async () => {
    if (!editingCell) return;
    const { id, field, value } = editingCell;
    setEditingCell(null);

    const payload: Record<string, string | number> = { [field]: value };
    const res = await fetch(`/api/budgets/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      showToast("セルの変更を保存し原価を再計算しました");
      loadData();
    } else {
      showToast("更新に失敗しました", "error");
    }
  };

  const handleAddRow = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/budgets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newRow),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "追加に失敗しました", "error");
      return;
    }
    setAddModalOpen(false);
    showToast("実行予算明細を追加しました");
    loadData();
  };

  const handleBulkPaste = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/budgets/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: pasteProjectId, tsv: pasteText }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "取込に失敗しました", "error");
      return;
    }
    setPasteModalOpen(false);
    setPasteText("");
    showToast(`Excelデータから ${d.inserted} 件の実行予算明細を一括登録しました`);
    loadData();
  };

  const handleDelete = async (item: BudgetItem) => {
    if (!confirm(`実行予算明細「${item.item_name}」をゴミ箱へ移動しますか？`)) return;
    const res = await fetch(`/api/budgets/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("実行予算明細をゴミ箱へ移動しました");
      loadData();
    }
  };

  const exportCsv = () => {
    const header = [
      "案件番号",
      "工事名称",
      "工種",
      "明細名称",
      "請負配賦額(税抜)",
      "当初実行予算(税抜)",
      "変更実行予算(税抜)",
      "発注済金額(税抜)",
      "未発注見込(税抜)",
      "最終予測原価(税抜)",
      "予測粗利(税抜)",
      "粗利率(%)",
      "予算超過額(税抜)",
      "請求済(税抜)",
      "支払済(税抜)",
      "備考",
    ];
    const rows = items.map((b) => [
      b.project_code ?? "",
      b.project_name ?? "",
      b.trade_name ?? "",
      b.item_name,
      b.contract_allocation,
      b.initial_budget,
      b.revised_budget,
      b.ordered_amount,
      b.estimated_unordered,
      b.forecast_cost,
      b.forecast_profit,
      b.forecast_margin.toFixed(1),
      b.budget_overrun,
      b.billed_amount,
      b.paid_amount,
      b.notes,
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
    a.download = `camel-works-budgets-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("実行予算CSVをダウンロードしました");
  };

  // Totals
  const totals = items.reduce(
    (acc, b) => ({
      contract: acc.contract + b.contract_allocation,
      initial: acc.initial + b.initial_budget,
      revised: acc.revised + b.revised_budget,
      ordered: acc.ordered + b.ordered_amount,
      unordered: acc.unordered + b.estimated_unordered,
      forecast: acc.forecast + b.forecast_cost,
      billed: acc.billed + b.billed_amount,
      paid: acc.paid + b.paid_amount,
      overrun: acc.overrun + b.budget_overrun,
    }),
    {
      contract: 0,
      initial: 0,
      revised: 0,
      ordered: 0,
      unordered: 0,
      forecast: 0,
      billed: 0,
      paid: 0,
      overrun: 0,
    }
  );
  const totalProfit = totals.contract - totals.forecast;
  const totalMargin = totals.contract > 0 ? (totalProfit / totals.contract) * 100 : 0;
  const overrunCount = items.filter((b) => b.budget_overrun > 0).length;

  const renderEditableNumberCell = (
    item: BudgetItem,
    field: Exclude<EditableField, "notes">,
    className = ""
  ) => {
    const isEditing = editingCell?.id === item.id && editingCell.field === field;
    if (isEditing) {
      return (
        <input
          autoFocus
          type="number"
          value={editingCell.value}
          onChange={(e) =>
            setEditingCell({ ...editingCell, value: e.target.value })
          }
          onBlur={commitCellEdit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitCellEdit();
            if (e.key === "Escape") setEditingCell(null);
          }}
          className="tabular-nums w-28 rounded border-2 border-[#1B3B6F] bg-white px-2 py-1 text-right text-xs font-semibold text-slate-900 focus:outline-none"
        />
      );
    }
    return (
      <button
        type="button"
        onClick={() => startCellEdit(item, field)}
        title="クリックして税抜金額を直接編集（Enterで保存）"
        className={`tabular-nums w-full rounded px-1.5 py-1 text-right transition hover:bg-sky-50 hover:ring-1 hover:ring-[#1B3B6F]/30 ${className}`}
      >
        {formatYen(item[field], includeTax, false)}
      </button>
    );
  };

  return (
    <AppShell
      title="実行予算・原価管理"
      subtitle="金額セルをクリックしてExcel感覚で直接編集・保存 ／ 発注承認額が自動連動"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPasteProjectId(
                projectFilter !== "all" ? projectFilter : projects[0]?.id ?? ""
              );
              setPasteModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            Excel一括貼付
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            CSV出力
          </button>
          <button
            type="button"
            onClick={() => {
              setNewRow({
                project_id:
                  projectFilter !== "all" ? projectFilter : projects[0]?.id ?? "",
                trade_category_id: "tr_08",
                item_name: "",
                contract_allocation: "0",
                initial_budget: "0",
                revised_budget: "",
                estimated_unordered: "",
                notes: "",
              });
              setAddModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
          >
            <Plus className="h-4 w-4" />
            明細を追加
          </button>
        </div>
      }
    >
      {/* Overrun Banner */}
      {overrunCount > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              実行予算超過アラート：{overrunCount} 工種で合計{" "}
              <span className="tabular-nums underline">
                {formatYen(totals.overrun, includeTax)}
              </span>{" "}
              の予算超過が見込まれます（赤色ハイライト行）。施主への追加変更見積またはVE検討を行ってください。
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOverrunOnly(!overrunOnly)}
            className="rounded-md bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700"
          >
            {overrunOnly ? "全件表示に戻す" : "超過行のみ絞り込む"}
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] text-slate-500">請負配賦合計</div>
          <div className="tabular-nums mt-1 text-base font-bold text-[#0F2540]">
            {formatYen(totals.contract, includeTax)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] text-slate-500">変更実行予算計</div>
          <div className="tabular-nums mt-1 text-base font-bold text-slate-800">
            {formatYen(totals.revised, includeTax)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] text-slate-500">発注済金額（自動連動）</div>
          <div className="tabular-nums mt-1 text-base font-bold text-[#1B3B6F]">
            {formatYen(totals.ordered, includeTax)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] text-slate-500">未発注見込計</div>
          <div className="tabular-nums mt-1 text-base font-bold text-slate-700">
            {formatYen(totals.unordered, includeTax)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] text-slate-500">最終予測原価計</div>
          <div className="tabular-nums mt-1 text-base font-bold text-slate-900">
            {formatYen(totals.forecast, includeTax)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] text-slate-500">最終予測粗利（率）</div>
          <div className="tabular-nums mt-1 text-base font-bold text-emerald-700">
            {formatYen(totalProfit, includeTax)}
            <span className="ml-1 text-xs">({formatPercent(totalMargin)})</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F2540]"
        >
          <option value="all">すべての現場</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.project_code} {p.name}
            </option>
          ))}
        </select>
        <select
          value={tradeFilter}
          onChange={(e) => setTradeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
        >
          <option value="all">すべての工種</option>
          {trades.map((t) => (
            <option key={t.id} value={t.id}>
              {t.code} {t.name}
            </option>
          ))}
        </select>
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="明細・工種・備考で検索..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-xs"
          />
        </div>
        <span className="ml-auto text-[11px] text-slate-500">
          ※ 青枠セルをクリックで直接編集（入力は税抜整数円 / 表示は上部トグル連動）
        </span>
      </div>

      {/* Excel-like Spreadsheet Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1380px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-[#0F2540] text-[11px] font-semibold text-white">
                <th className="px-3 py-2.5">現場 / 工種 / 明細</th>
                <th className="px-2 py-2.5 text-right">請負配賦</th>
                <th className="px-2 py-2.5 text-right">当初予算</th>
                <th className="px-2 py-2.5 text-right">変更予算</th>
                <th className="bg-[#1B3B6F] px-2 py-2.5 text-right">発注済(連動)</th>
                <th className="px-2 py-2.5 text-right">未発注見込</th>
                <th className="px-2 py-2.5 text-right">最終予測原価</th>
                <th className="px-2 py-2.5 text-right">予測粗利(率)</th>
                <th className="px-2 py-2.5 text-right">予算超過</th>
                <th className="px-2 py-2.5 text-right">請求済</th>
                <th className="px-2 py-2.5 text-right">支払済</th>
                <th className="px-2 py-2.5">備考</th>
                <th className="px-2 py-2.5 text-center">削除</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={13} className="p-8 text-center text-slate-500">
                    読み込み中...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={13} className="p-10 text-center text-slate-500">
                    該当する実行予算明細がありません。
                  </td>
                </tr>
              ) : (
                items.map((b) => {
                  const isOver = b.budget_overrun > 0;
                  return (
                    <tr
                      key={b.id}
                      className={
                        isOver
                          ? "bg-rose-50/75 hover:bg-rose-50"
                          : "hover:bg-slate-50/80"
                      }
                    >
                      <td className="border-r border-slate-100 px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] font-bold text-[#0F2540]">
                            {b.trade_name}
                          </span>
                          {projectFilter === "all" && (
                            <span className="truncate text-[10px] text-slate-500">
                              {b.project_code}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-800">
                          {b.item_name}
                        </div>
                      </td>
                      <td className="border-r border-slate-100 px-1.5 py-1.5">
                        {renderEditableNumberCell(b, "contract_allocation")}
                      </td>
                      <td className="border-r border-slate-100 px-1.5 py-1.5">
                        {renderEditableNumberCell(b, "initial_budget")}
                      </td>
                      <td className="border-r border-slate-100 px-1.5 py-1.5">
                        {renderEditableNumberCell(b, "revised_budget", "font-semibold")}
                      </td>
                      <td className="tabular-nums border-r border-slate-100 bg-sky-50/40 px-2.5 py-2 text-right font-bold text-[#1B3B6F]">
                        {formatYen(b.ordered_amount, includeTax, false)}
                      </td>
                      <td className="border-r border-slate-100 px-1.5 py-1.5">
                        {renderEditableNumberCell(b, "estimated_unordered")}
                      </td>
                      <td className="tabular-nums border-r border-slate-100 px-2.5 py-2 text-right font-bold text-slate-900">
                        {formatYen(b.forecast_cost, includeTax, false)}
                      </td>
                      <td className="tabular-nums border-r border-slate-100 px-2.5 py-2 text-right">
                        <div
                          className={
                            b.forecast_profit < 0
                              ? "font-bold text-rose-600"
                              : "font-bold text-emerald-700"
                          }
                        >
                          {formatYen(b.forecast_profit, includeTax, false)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {formatPercent(b.forecast_margin)}
                        </div>
                      </td>
                      <td className="tabular-nums border-r border-slate-100 px-2.5 py-2 text-right font-bold text-rose-600">
                        {isOver ? `+${formatYen(b.budget_overrun, includeTax, false)}` : "—"}
                      </td>
                      <td className="border-r border-slate-100 px-1.5 py-1.5">
                        {renderEditableNumberCell(b, "billed_amount")}
                      </td>
                      <td className="border-r border-slate-100 px-1.5 py-1.5">
                        {renderEditableNumberCell(b, "paid_amount")}
                      </td>
                      <td className="border-r border-slate-100 px-2 py-1.5">
                        {editingCell?.id === b.id && editingCell.field === "notes" ? (
                          <input
                            autoFocus
                            value={editingCell.value}
                            onChange={(e) =>
                              setEditingCell({ ...editingCell, value: e.target.value })
                            }
                            onBlur={commitCellEdit}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitCellEdit();
                              if (e.key === "Escape") setEditingCell(null);
                            }}
                            className="w-36 rounded border-2 border-[#1B3B6F] px-1.5 py-1 text-xs"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => startCellEdit(b, "notes")}
                            className="max-w-[150px] truncate text-left text-[11px] text-slate-600 hover:text-[#1B3B6F]"
                          >
                            {b.notes || "—"}
                          </button>
                        )}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleDelete(b)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {items.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100 font-bold text-[#0F2540]">
                  <td className="px-3 py-2.5">表示合計（{items.length}明細）</td>
                  <td className="tabular-nums px-2.5 py-2.5 text-right">{formatYen(totals.contract, includeTax, false)}</td>
                  <td className="tabular-nums px-2.5 py-2.5 text-right">{formatYen(totals.initial, includeTax, false)}</td>
                  <td className="tabular-nums px-2.5 py-2.5 text-right">{formatYen(totals.revised, includeTax, false)}</td>
                  <td className="tabular-nums px-2.5 py-2.5 text-right text-[#1B3B6F]">{formatYen(totals.ordered, includeTax, false)}</td>
                  <td className="tabular-nums px-2.5 py-2.5 text-right">{formatYen(totals.unordered, includeTax, false)}</td>
                  <td className="tabular-nums px-2.5 py-2.5 text-right">{formatYen(totals.forecast, includeTax, false)}</td>
                  <td className="tabular-nums px-2.5 py-2.5 text-right text-emerald-700">
                    {formatYen(totalProfit, includeTax, false)} ({formatPercent(totalMargin)})
                  </td>
                  <td className="tabular-nums px-2.5 py-2.5 text-right text-rose-600">
                    {totals.overrun > 0 ? `+${formatYen(totals.overrun, includeTax, false)}` : "—"}
                  </td>
                  <td className="tabular-nums px-2.5 py-2.5 text-right">{formatYen(totals.billed, includeTax, false)}</td>
                  <td className="tabular-nums px-2.5 py-2.5 text-right">{formatYen(totals.paid, includeTax, false)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Add Single Budget Row Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-bold text-[#0F2540]">実行予算明細の追加</h2>
              <button type="button" onClick={() => setAddModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAddRow} className="space-y-3.5 p-6 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">対象現場</label>
                <select
                  required
                  value={newRow.project_id}
                  onChange={(e) => setNewRow({ ...newRow, project_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.project_code} {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">工種</label>
                <select
                  required
                  value={newRow.trade_category_id}
                  onChange={(e) =>
                    setNewRow({ ...newRow, trade_category_id: e.target.value })
                  }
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
                <label className="mb-1 block font-semibold text-slate-700">明細名称</label>
                <input
                  required
                  value={newRow.item_name}
                  onChange={(e) => setNewRow({ ...newRow, item_name: e.target.value })}
                  placeholder="例：防水・シーリング工事一式"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    請負配賦額（税抜）
                  </label>
                  <input
                    type="number"
                    value={newRow.contract_allocation}
                    onChange={(e) =>
                      setNewRow({ ...newRow, contract_allocation: e.target.value })
                    }
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    当初実行予算（税抜）
                  </label>
                  <input
                    type="number"
                    value={newRow.initial_budget}
                    onChange={(e) =>
                      setNewRow({ ...newRow, initial_budget: e.target.value })
                    }
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">備考</label>
                <input
                  value={newRow.notes}
                  onChange={(e) => setNewRow({ ...newRow, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F2540] px-5 py-2 font-semibold text-white hover:bg-[#1B3B6F]"
                >
                  追加
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel TSV Bulk Paste Modal */}
      {pasteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <ClipboardPaste className="h-5 w-5 text-[#1B3B6F]" />
                <h2 className="text-base font-bold text-[#0F2540]">
                  Excel 一括コピー＆貼り付け取込（TSV / CSV）
                </h2>
              </div>
              <button type="button" onClick={() => setPasteModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleBulkPaste} className="space-y-4 p-6 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">取込先現場</label>
                <select
                  required
                  value={pasteProjectId}
                  onChange={(e) => setPasteProjectId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.project_code} {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-semibold text-slate-700">
                    Excelからコピーした行をそのまま貼り付け（列順: 工種 / 明細名称 / 請負配賦 / 当初予算 / 変更予算 / 未発注見込 / 備考）
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setPasteText(
                        "防水・シーリング\t屋上シート防水・外壁シーリング一式\t2800000\t2200000\t2200000\t2200000\tExcel一括取込テスト\n塗装工事\t鉄骨錆止め・内外装塗装一式\t1900000\t1500000\t1500000\t1500000\tExcel一括取込テスト"
                      )
                    }
                    className="font-semibold text-[#1B3B6F] hover:underline"
                  >
                    サンプルデータを挿入
                  </button>
                </div>
                <textarea
                  required
                  rows={7}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={"塗装工事\t外壁塗装一式\t2000000\t1600000\t1600000\t1600000\tメモ"}
                  className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasteModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F2540] px-5 py-2 font-semibold text-white hover:bg-[#1B3B6F]"
                >
                  一括登録を実行
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function BudgetsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">読み込み中...</div>}>
      <BudgetsContent />
    </Suspense>
  );
}
