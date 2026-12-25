"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRightCircle,
  CalendarClock,
  ClipboardList,
  Copy,
  Mail,
  Plus,
  Scale,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  formatYen,
  RFQ_STATUS_META,
  subtractDays,
  type Project,
  type Rfq,
  type RfqStatus,
  type TradeCategory,
  type Vendor,
} from "@/lib/types";

export default function RfqsPage() {
  const router = useRouter();
  const { user, includeTax, showToast } = useApp();
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [trades, setTrades] = useState<TradeCategory[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<"list" | "compare">("list");
  const [projectFilter, setProjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [q, setQ] = useState("");

  // Create RFQ Modal (supports multi-vendor competitive bidding + live 6-stage reverse calc preview)
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    project_id: "",
    trade_category_id: "tr_08",
    vendor_ids: [] as string[],
    title: "",
    work_start_date: "2027-02-20",
    create_task: true,
    notes: "",
  });

  // Email preview modal
  const [emailRfq, setEmailRfq] = useState<Rfq | null>(null);

  // Inline quote edit
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [editingQuoteValue, setEditingQuoteValue] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (projectFilter !== "all") params.set("projectId", projectFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (q) params.set("q", q);
      const [rRes, pRes, tRes, vRes] = await Promise.all([
        fetch(`/api/rfqs?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/trades", { cache: "no-store" }),
        fetch("/api/vendors", { cache: "no-store" }),
      ]);
      if (rRes.ok) setRfqs((await rRes.json()).rfqs ?? []);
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

  const selectedTrade = trades.find((t) => t.id === form.trade_category_id);
  const previewSchedule = useMemo(() => {
    if (!form.work_start_date || !selectedTrade) return null;
    return {
      rfq: subtractDays(form.work_start_date, selectedTrade.rfq_days_before),
      quote: subtractDays(form.work_start_date, selectedTrade.quote_due_days_before),
      decision: subtractDays(form.work_start_date, selectedTrade.decision_days_before),
      order: subtractDays(form.work_start_date, selectedTrade.order_due_days_before),
      meeting: subtractDays(form.work_start_date, selectedTrade.pre_meeting_days_before),
      final: subtractDays(form.work_start_date, selectedTrade.final_check_days_before),
    };
  }, [form.work_start_date, selectedTrade]);

  // Group RFQs by (project + trade) for competitive quote comparison table
  const compareGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        project_name: string;
        project_code: string;
        trade_name: string;
        budget_target: number;
        work_start_date: string;
        order_due_date: string;
        items: Rfq[];
      }
    >();
    for (const r of rfqs) {
      const key = `${r.project_id}__${r.trade_category_id}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(r);
      } else {
        map.set(key, {
          key,
          project_name: r.project_name ?? "",
          project_code: r.project_code ?? "",
          trade_name: r.trade_name ?? "",
          budget_target: r.budget_target ?? 0,
          work_start_date: r.work_start_date,
          order_due_date: r.order_due_date,
          items: [r],
        });
      }
    }
    return Array.from(map.values());
  }, [rfqs]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.vendor_ids.length === 0) {
      showToast("見積依頼先の協力業者を1社以上選択してください", "error");
      return;
    }
    const res = await fetch("/api/rfqs", {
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
    showToast(
      `見積依頼を ${d.ids.length} 社分登録し、発注期限（${d.schedule.orderDue}）まで自動逆算しました`
    );
    loadData();
  };

  const saveQuoteAmount = async (id: string) => {
    const res = await fetch(`/api/rfqs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quoted_amount: editingQuoteValue }),
    });
    setEditingQuoteId(null);
    if (res.ok) {
      showToast("見積回答金額を保存しました");
      loadData();
    }
  };

  const updateRfqStatus = async (id: string, status: RfqStatus) => {
    const res = await fetch(`/api/rfqs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast("ステータスを更新しました");
      loadData();
    }
  };

  const convertToOrder = async (rfq: Rfq) => {
    if (
      !confirm(
        `${rfq.vendor_name}（見積額 ${formatYen(
          rfq.quoted_amount,
          includeTax
        )}）を採用し、発注書（承認申請）を自動生成しますか？\n※ 同一工種の他社見積は自動で「不採用」になります。`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/rfqs/${rfq.id}/convert-to-order`, {
      method: "POST",
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "発注転記に失敗しました", "error");
      return;
    }
    showToast(`発注書 ${d.order_number} を自動生成しました（発注管理画面へ移動します）`);
    router.push("/orders");
  };

  const handleDelete = async (rfq: Rfq) => {
    if (!confirm(`見積依頼「${rfq.title}（${rfq.vendor_name}）」を削除しますか？`)) return;
    const res = await fetch(`/api/rfqs/${rfq.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("見積依頼をゴミ箱へ移動しました");
      loadData();
    }
  };

  const buildEmailBody = (r: Rfq) => `件名：【お見積りのご依頼】${r.project_name}（${r.trade_name}）

${r.vendor_name}
${r.vendor_contact || "ご担当者"} 様

いつも大変お世話になっております。
キャメルワークス株式会社でございます。

下記工事につきまして、お見積りのご提出をお願い申し上げます。

■ 工事名称：${r.project_name}（${r.project_code}）
■ 対象工種：${r.trade_name}（${r.title}）
■ 施工開始予定日：${r.work_start_date}
■ お見積りご回答期限：${r.quote_due_date}
■ 発注予定日：${r.order_due_date}
■ お支払条件：${r.vendor_payment_terms || "貴社規定条件にて"}

図面・仕様書一式を添付いたしますので、ご確認のうえご不明点がございましたらご連絡ください。
何卒よろしくお願い申し上げます。`;

  return (
    <AppShell
      title="見積依頼・自動逆算・相見積比較"
      subtitle="施工開始日から6段階の手配期限を自動逆算 ／ 相見積採用からワンクリックで発注書へ転記"
      actions={
        <button
          id="btn-new-rfq"
          type="button"
          onClick={() => {
            setForm({
              project_id: projects[0]?.id ?? "",
              trade_category_id: "tr_08",
              vendor_ids: [],
              title: "",
              work_start_date: "2027-02-20",
              create_task: true,
              notes: "",
            });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
        >
          <Plus className="h-4 w-4" />
          見積依頼を作成（自動逆算）
        </button>
      }
    >
      {/* Tabs + Filters */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab("list")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
              tab === "list" ? "bg-[#0F2540] text-white" : "text-slate-600"
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            見積依頼＆逆算スケジュール
          </button>
          <button
            type="button"
            onClick={() => setTab("compare")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${
              tab === "compare" ? "bg-[#0F2540] text-white" : "text-slate-600"
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            相見積比較表（{compareGroups.length}工種）
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">すべての状態</option>
            {Object.entries(RFQ_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="業者・工種で検索..."
              className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
        </div>
      </div>

      {tab === "list" ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1160px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="px-4 py-3">現場 / 工種 / 業者</th>
                  <th className="px-2.5 py-3">施工開始日</th>
                  <th className="px-2.5 py-3">依頼→回答→決定→発注期限（自動逆算）</th>
                  <th className="px-3 py-3 text-right">回答金額（クリック入力）</th>
                  <th className="px-3 py-3 text-right">予算差額</th>
                  <th className="px-3 py-3">ステータス</th>
                  <th className="px-4 py-3 text-right">アクション</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      読み込み中...
                    </td>
                  </tr>
                ) : rfqs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-slate-500">
                      見積依頼がありません。
                    </td>
                  </tr>
                ) : (
                  rfqs.map((r) => {
                    const diff =
                      r.quoted_amount !== null && (r.budget_target ?? 0) > 0
                        ? r.quoted_amount - (r.budget_target ?? 0)
                        : null;
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-[#0F2540]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#0F2540]">
                              {r.trade_name}
                            </span>
                            <span className="font-bold text-slate-900">
                              {r.vendor_name}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-600">
                            {r.project_code} {r.project_name}
                          </div>
                        </td>
                        <td className="tabular-nums px-2.5 py-3 font-bold text-[#0F2540]">
                          {r.work_start_date}
                          <div className="text-[10px] font-normal text-slate-500">
                            前打合: {r.pre_meeting_date}
                          </div>
                        </td>
                        <td className="px-2.5 py-3">
                          <div className="flex flex-wrap items-center gap-1.5 tabular-nums text-[10px]">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                              依頼 {r.rfq_due_date.slice(5)}
                            </span>
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800">
                              回答 {r.quote_due_date.slice(5)}
                            </span>
                            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-800">
                              決定 {r.decision_due_date.slice(5)}
                            </span>
                            <span className="rounded bg-rose-50 px-1.5 py-0.5 font-bold text-rose-700">
                              発注 {r.order_due_date.slice(5)}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right">
                          {editingQuoteId === r.id ? (
                            <input
                              autoFocus
                              type="number"
                              value={editingQuoteValue}
                              onChange={(e) => setEditingQuoteValue(e.target.value)}
                              onBlur={() => saveQuoteAmount(r.id)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") saveQuoteAmount(r.id);
                                if (e.key === "Escape") setEditingQuoteId(null);
                              }}
                              className="tabular-nums w-28 rounded border-2 border-[#1B3B6F] px-2 py-1 text-right text-xs font-bold"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingQuoteId(r.id);
                                setEditingQuoteValue(
                                  r.quoted_amount !== null ? String(r.quoted_amount) : ""
                                );
                              }}
                              className="tabular-nums rounded px-2 py-1 font-bold text-slate-800 hover:bg-sky-50 hover:text-[#1B3B6F]"
                            >
                              {r.quoted_amount !== null
                                ? formatYen(r.quoted_amount, includeTax)
                                : "金額を入力..."}
                            </button>
                          )}
                        </td>
                        <td className="tabular-nums px-3 py-3 text-right text-[11px]">
                          {diff === null ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span
                              className={
                                diff > 0
                                  ? "font-bold text-rose-600"
                                  : "font-bold text-emerald-700"
                              }
                            >
                              {diff > 0 ? "+" : ""}
                              {formatYen(diff, includeTax)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <select
                            value={r.status}
                            onChange={(e) =>
                              updateRfqStatus(r.id, e.target.value as RfqStatus)
                            }
                            className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                              RFQ_STATUS_META[r.status]?.badgeClass ?? ""
                            }`}
                          >
                            {Object.entries(RFQ_STATUS_META).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEmailRfq(r)}
                              title="見積依頼メール自動生成"
                              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            >
                              <Mail className="h-3.5 w-3.5" />
                            </button>
                            {r.quoted_amount !== null && !r.linked_order_id && (
                              <button
                                type="button"
                                onClick={() => convertToOrder(r)}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                              >
                                <ArrowRightCircle className="h-3.5 w-3.5" />
                                採用→発注
                              </button>
                            )}
                            {r.linked_order_id && (
                              <span className="rounded bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                                発注転記済
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(r)}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Competitive Quote Comparison Matrix */
        <div className="space-y-5">
          {compareGroups.map((group) => {
            const quotedAmounts = group.items
              .map((i) => i.quoted_amount)
              .filter((v): v is number => v !== null && v > 0);
            const lowest = quotedAmounts.length > 0 ? Math.min(...quotedAmounts) : null;

            return (
              <div
                key={group.key}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#0F2540] px-2 py-0.5 text-[11px] font-bold text-white">
                        {group.trade_name}
                      </span>
                      <span className="text-sm font-bold text-[#0F2540]">
                        {group.project_code} {group.project_name}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      施工開始: {group.work_start_date} ／ 発注期限: {group.order_due_date}
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="text-slate-500">実行予算目標</div>
                    <div className="tabular-nums text-sm font-bold text-[#0F2540]">
                      {formatYen(group.budget_target, includeTax)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0">
                  {group.items.map((item) => {
                    const isLowest =
                      lowest !== null && item.quoted_amount === lowest;
                    const diff =
                      item.quoted_amount !== null && group.budget_target > 0
                        ? item.quoted_amount - group.budget_target
                        : null;
                    return (
                      <div
                        key={item.id}
                        className={`p-4 ${isLowest ? "bg-emerald-50/40" : ""}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {item.vendor_name}
                          </span>
                          {isLowest && (
                            <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              最安値
                            </span>
                          )}
                        </div>
                        <div className="tabular-nums mt-3 text-xl font-extrabold text-[#0F2540]">
                          {item.quoted_amount !== null
                            ? formatYen(item.quoted_amount, includeTax)
                            : "回答待ち"}
                        </div>
                        {diff !== null && (
                          <div
                            className={`tabular-nums mt-1 text-xs font-semibold ${
                              diff > 0 ? "text-rose-600" : "text-emerald-700"
                            }`}
                          >
                            予算比: {diff > 0 ? "+" : ""}
                            {formatYen(diff, includeTax)}
                          </div>
                        )}
                        <p className="mt-2 min-h-[32px] text-xs text-slate-600">
                          {item.notes || "条件メモなし"}
                        </p>
                        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              RFQ_STATUS_META[item.status].badgeClass
                            }`}
                          >
                            {RFQ_STATUS_META[item.status].label}
                          </span>
                          {item.quoted_amount !== null && !item.linked_order_id && (
                            <button
                              type="button"
                              onClick={() => convertToOrder(item)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#0F2540] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
                            >
                              <ArrowRightCircle className="h-3.5 w-3.5" />
                              この業者で発注書作成
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create RFQ Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-[#1B3B6F]" />
                <h2 className="text-base font-bold text-[#0F2540]">
                  見積依頼の作成（施工日から6段階期限を自動逆算）
                </h2>
              </div>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 p-6 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">対象工種</label>
                  <select
                    required
                    value={form.trade_category_id}
                    onChange={(e) =>
                      setForm({ ...form, trade_category_id: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {trades.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} {t.name}（依頼{t.rfq_days_before}日前）
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    施工開始予定日 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    type="date"
                    value={form.work_start_date}
                    onChange={(e) =>
                      setForm({ ...form, work_start_date: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              {/* Live 6-stage reverse-calculation preview */}
              {previewSchedule && selectedTrade && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5">
                  <div className="mb-2 font-bold text-[#0F2540]">
                    自動逆算スケジュールプレビュー（{selectedTrade.name}ルール適用）
                  </div>
                  <div className="grid grid-cols-2 gap-2 tabular-nums sm:grid-cols-3">
                    <div className="rounded bg-white p-2">
                      <div className="text-[10px] text-slate-500">
                        見積依頼（{selectedTrade.rfq_days_before}日前）
                      </div>
                      <div className="font-bold text-slate-800">{previewSchedule.rfq}</div>
                    </div>
                    <div className="rounded bg-white p-2">
                      <div className="text-[10px] text-slate-500">
                        回答期限（{selectedTrade.quote_due_days_before}日前）
                      </div>
                      <div className="font-bold text-amber-700">{previewSchedule.quote}</div>
                    </div>
                    <div className="rounded bg-white p-2">
                      <div className="text-[10px] text-slate-500">
                        業者決定（{selectedTrade.decision_days_before}日前）
                      </div>
                      <div className="font-bold text-sky-800">{previewSchedule.decision}</div>
                    </div>
                    <div className="rounded bg-white p-2">
                      <div className="text-[10px] text-slate-500">
                        発注期限（{selectedTrade.order_due_days_before}日前）
                      </div>
                      <div className="font-bold text-rose-700">{previewSchedule.order}</div>
                    </div>
                    <div className="rounded bg-white p-2">
                      <div className="text-[10px] text-slate-500">
                        施工前打合（{selectedTrade.pre_meeting_days_before}日前）
                      </div>
                      <div className="font-bold text-slate-800">{previewSchedule.meeting}</div>
                    </div>
                    <div className="rounded bg-white p-2">
                      <div className="text-[10px] text-slate-500">
                        最終確認（{selectedTrade.final_check_days_before}日前）
                      </div>
                      <div className="font-bold text-slate-800">{previewSchedule.final}</div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">件名</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="例：外構アスファルト舗装・ライン引き工事一式"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-slate-700">
                  見積依頼先の協力業者（相見積のため複数選択可）
                </label>
                <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:grid-cols-2">
                  {vendors.map((v) => {
                    const checked = form.vendor_ids.includes(v.id);
                    return (
                      <label
                        key={v.id}
                        className={`flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-2 ${
                          checked
                            ? "border-[#0F2540] bg-[#0F2540]/5 font-semibold"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setForm((prev) => ({
                              ...prev,
                              vendor_ids: checked
                                ? prev.vendor_ids.filter((id) => id !== v.id)
                                : [...prev.vendor_ids, v.id],
                            }))
                          }
                        />
                        <div className="min-w-0">
                          <div className="truncate text-slate-800">{v.company_name}</div>
                          <div className="truncate text-[10px] text-slate-500">
                            {v.trades.join(" / ")}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.create_task}
                  onChange={(e) =>
                    setForm({ ...form, create_task: e.target.checked })
                  }
                />
                発注期限タスクを自動でタスク管理へ登録する（発注忘れ防止）
              </label>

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
                  見積依頼を一括登録
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Auto-generated RFQ Email Modal */}
      {emailRfq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-sm font-bold text-[#0F2540]">
                見積依頼メール文面（自動生成・確認後送信）
              </h2>
              <button type="button" onClick={() => setEmailRfq(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 p-6 text-xs">
              <div className="text-slate-600">
                宛先: <span className="font-semibold text-slate-900">{emailRfq.vendor_email || "メールアドレス未登録"}</span>
              </div>
              <textarea
                readOnly
                rows={14}
                value={buildEmailBody(emailRfq)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-relaxed"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEmailRfq(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  閉じる
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(buildEmailBody(emailRfq));
                    showToast("見積依頼メール文面をクリップボードにコピーしました");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-4 py-2 font-semibold text-white hover:bg-[#1B3B6F]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  文面をコピー
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
