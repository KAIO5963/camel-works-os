"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  FileCheck,
  FileSignature,
  Plus,
  Printer,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  applyTax,
  formatYen,
  ORDER_APPROVAL_META,
  ORDER_WORK_META,
  type OrderWorkStatus,
  type Project,
  type PurchaseOrder,
  type TradeCategory,
  type Vendor,
} from "@/lib/types";

export default function OrdersPage() {
  const { user, includeTax, showToast } = useApp();
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [trades, setTrades] = useState<TradeCategory[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);

  const [projectFilter, setProjectFilter] = useState("all");
  const [approvalFilter, setApprovalFilter] = useState("all");
  const [ackFilter, setAckFilter] = useState("all");
  const [q, setQ] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    project_id: "",
    trade_category_id: "tr_08",
    vendor_id: "",
    title: "",
    order_amount: "",
    order_date: new Date().toISOString().slice(0, 10),
    delivery_date: "",
    payment_terms: "月末締め翌月末払い",
    submit_for_approval: true,
    notes: "",
  });

  // Printable Purchase Order Preview Modal
  const [printOrder, setPrintOrder] = useState<PurchaseOrder | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (projectFilter !== "all") params.set("projectId", projectFilter);
      if (approvalFilter !== "all") params.set("approval", approvalFilter);
      if (ackFilter !== "all") params.set("ack", ackFilter);
      if (q) params.set("q", q);
      const [oRes, pRes, tRes, vRes] = await Promise.all([
        fetch(`/api/orders?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/trades", { cache: "no-store" }),
        fetch("/api/vendors", { cache: "no-store" }),
      ]);
      if (oRes.ok) setOrders((await oRes.json()).orders ?? []);
      if (pRes.ok) setProjects((await pRes.json()).projects ?? []);
      if (tRes.ok) setTrades((await tRes.json()).trades ?? []);
      if (vRes.ok) setVendors((await vRes.json()).vendors ?? []);
    } finally {
      setLoading(false);
    }
  }, [projectFilter, approvalFilter, ackFilter, q]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "発注書の登録に失敗しました", "error");
      return;
    }
    setModalOpen(false);
    showToast(`発注書 ${d.order_number} を登録しました`);
    loadData();
  };

  const handleAction = async (
    order: PurchaseOrder,
    action: "approve" | "reject" | "submit"
  ) => {
    let reason = "";
    if (action === "reject") {
      reason = prompt("差戻し理由を入力してください（任意）") ?? "";
    }
    if (
      action === "approve" &&
      !confirm(
        `発注書 ${order.order_number}（${order.vendor_name} / ${formatYen(
          order.order_amount,
          includeTax
        )}）を正式承認しますか？\n承認すると実行予算の「発注済金額」へ自動計上されます。`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, reason }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "処理に失敗しました", "error");
      return;
    }
    showToast(
      action === "approve"
        ? `${order.order_number} を承認し、実行予算へ自動連動しました`
        : action === "reject"
        ? `${order.order_number} を差戻しました`
        : `${order.order_number} を承認申請しました`
    );
    loadData();
  };

  const toggleAck = async (order: PurchaseOrder) => {
    const res = await fetch(`/api/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ack_received: order.ack_received === 0 }),
    });
    if (res.ok) {
      showToast(
        order.ack_received === 0
          ? "注文請書を「回収済」に更新しました"
          : "注文請書を「未回収」に戻しました"
      );
      loadData();
    }
  };

  const updateWorkStatus = async (id: string, work_status: OrderWorkStatus) => {
    const res = await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ work_status }),
    });
    if (res.ok) {
      showToast("施工・検収ステータスを更新しました");
      loadData();
    }
  };

  const handleDelete = async (order: PurchaseOrder) => {
    if (!confirm(`発注書 ${order.order_number} をゴミ箱へ移動しますか？`)) return;
    const res = await fetch(`/api/orders/${order.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("発注書をゴミ箱へ移動しました");
      loadData();
    }
  };

  const approvedTotal = orders
    .filter((o) => o.approval_status === "approved")
    .reduce((s, o) => s + o.order_amount, 0);
  const pendingCount = orders.filter((o) => o.approval_status === "pending").length;
  const missingAckCount = orders.filter(
    (o) => o.approval_status === "approved" && o.ack_received === 0
  ).length;

  return (
    <AppShell
      title="発注管理・承認ワークフロー"
      subtitle="金額確定・発注は人間による承認制 ／ 承認と同時に実行予算へ自動計上・発注書PDF印刷対応"
      actions={
        <button
          id="btn-new-order"
          type="button"
          onClick={() => {
            setForm({
              project_id: projects[0]?.id ?? "",
              trade_category_id: "tr_08",
              vendor_id: vendors[0]?.id ?? "",
              title: "",
              order_amount: "",
              order_date: new Date().toISOString().slice(0, 10),
              delivery_date: "",
              payment_terms: vendors[0]?.payment_terms || "月末締め翌月末払い",
              submit_for_approval: true,
              notes: "",
            });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
        >
          <Plus className="h-4 w-4" />
          発注書を新規作成
        </button>
      }
    >
      {/* Approval Gate Notice + Summary */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[11px] text-slate-500">承認済・発注累計（表示中）</div>
          <div className="tabular-nums mt-1 text-xl font-bold text-[#0F2540]">
            {formatYen(approvedTotal, includeTax)}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800">
            <span>代表承認待ち</span>
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div className="tabular-nums mt-1 text-xl font-bold text-amber-900">
            {pendingCount} 件
          </div>
          <div className="mt-0.5 text-[11px] text-amber-800">
            {user?.role === "admin"
              ? "管理者権限でログイン中：一覧から即承認できます"
              : "承認には代表取締役（管理者）アカウントが必要です"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[11px] text-slate-500">注文請書 未回収</div>
          <div className="tabular-nums mt-1 text-xl font-bold text-rose-600">
            {missingAckCount} 件
          </div>
          <button
            type="button"
            onClick={() =>
              setAckFilter(ackFilter === "missing" ? "all" : "missing")
            }
            className="mt-0.5 text-[11px] font-semibold text-[#1B3B6F] hover:underline"
          >
            {ackFilter === "missing" ? "全件表示に戻す" : "未回収のみ絞り込む →"}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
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
          value={approvalFilter}
          onChange={(e) => setApprovalFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
        >
          <option value="all">すべての承認状態</option>
          {Object.entries(ORDER_APPROVAL_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="発注番号・件名・業者で検索..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1160px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="px-4 py-3">発注番号 / 件名 / 現場</th>
                <th className="px-3 py-3">協力業者 / 工種</th>
                <th className="px-3 py-3 text-right">発注金額</th>
                <th className="px-3 py-3">発注日 / 納期</th>
                <th className="px-3 py-3">承認ステータス</th>
                <th className="px-3 py-3">注文請書 / 進捗</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    読み込み中...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500">
                    発注データがありません。
                  </td>
                </tr>
              ) : (
                orders.map((o) => {
                  const appr = ORDER_APPROVAL_META[o.approval_status];
                  return (
                    <tr
                      key={o.id}
                      className={
                        o.approval_status === "pending"
                          ? "bg-amber-50/40 hover:bg-amber-50/70"
                          : "hover:bg-slate-50/70"
                      }
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-[#0F2540]">
                            {o.order_number}
                          </span>
                          <span className="font-bold text-slate-900">{o.title}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {o.project_code} {o.project_name}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-800">{o.vendor_name}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {o.trade_name} ／ {o.payment_terms}
                        </div>
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right font-bold text-[#0F2540]">
                        {formatYen(o.order_amount, includeTax)}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-[11px] text-slate-600">
                        <div>発注: {o.order_date}</div>
                        <div>納期: {o.delivery_date || "—"}</div>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${appr.badgeClass}`}
                        >
                          {appr.label}
                        </span>
                        {o.approved_by_name && (
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            承認: {o.approved_by_name}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleAck(o)}
                            className={`inline-flex w-fit items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold ${
                              o.ack_received
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-rose-200 bg-rose-50 text-rose-700"
                            }`}
                          >
                            <FileCheck className="h-3 w-3" />
                            {o.ack_received
                              ? `請書回収済 (${o.ack_received_date ?? ""})`
                              : "請書未回収（クリックで回収）"}
                          </button>
                          <select
                            value={o.work_status}
                            onChange={(e) =>
                              updateWorkStatus(o.id, e.target.value as OrderWorkStatus)
                            }
                            className="w-28 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium"
                          >
                            {Object.entries(ORDER_WORK_META).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {o.approval_status === "draft" && (
                            <button
                              type="button"
                              onClick={() => handleAction(o, "submit")}
                              className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                            >
                              <Send className="h-3 w-3" />
                              承認申請
                            </button>
                          )}
                          {o.approval_status === "pending" && user?.role === "admin" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleAction(o, "approve")}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                承認
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAction(o, "reject")}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                差戻
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setPrintOrder(o)}
                            title="発注書プレビュー・印刷/PDF"
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F2540]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(o)}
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

      {/* New Order Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <FileSignature className="h-5 w-5 text-[#1B3B6F]" />
                <h2 className="text-base font-bold text-[#0F2540]">
                  発注書の新規作成（発注番号自動採番）
                </h2>
              </div>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5 p-6 text-xs">
              <div>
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">工種</label>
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
                        {t.code} {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">発注先協力業者</label>
                  <select
                    required
                    value={form.vendor_id}
                    onChange={(e) => {
                      const v = vendors.find((x) => x.id === e.target.value);
                      setForm({
                        ...form,
                        vendor_id: e.target.value,
                        payment_terms: v?.payment_terms || form.payment_terms,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.company_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">発注件名</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="例：〇〇店 内装仕上工事一式"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    発注金額（税抜・円）
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={form.order_amount}
                    onChange={(e) =>
                      setForm({ ...form, order_amount: e.target.value })
                    }
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">支払条件</label>
                  <input
                    value={form.payment_terms}
                    onChange={(e) =>
                      setForm({ ...form, payment_terms: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">発注日</label>
                  <input
                    type="date"
                    value={form.order_date}
                    onChange={(e) =>
                      setForm({ ...form, order_date: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">工期・納期</label>
                  <input
                    type="date"
                    value={form.delivery_date}
                    onChange={(e) =>
                      setForm({ ...form, delivery_date: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">備考・条件</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.submit_for_approval}
                  onChange={(e) =>
                    setForm({ ...form, submit_for_approval: e.target.checked })
                  }
                />
                作成と同時に代表へ承認申請する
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
                  発注書を作成
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Purchase Order Document Preview */}
      {printOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
              <span className="text-sm font-bold text-[#0F2540]">
                注文書プレビュー（{printOrder.order_number}）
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
                  onClick={() => setPrintOrder(null)}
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
                    注 文 書
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    建設業法第19条に基づく工事請負注文書
                  </p>
                </div>
                <div className="text-right text-xs">
                  <div className="tabular-nums font-bold">
                    注文番号：{printOrder.order_number}
                  </div>
                  <div className="tabular-nums mt-0.5">
                    発行日：{printOrder.order_date}
                  </div>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-6 text-xs">
                <div>
                  <div className="border-b border-slate-400 pb-1 text-base font-bold">
                    {printOrder.vendor_name} 御中
                  </div>
                  <div className="mt-2 space-y-0.5 text-slate-600">
                    <div>ご担当：{printOrder.vendor_contact || "ご担当者"} 様</div>
                    <div>TEL：{printOrder.vendor_phone || "—"}</div>
                    <div>登録番号：{printOrder.vendor_invoice_number || "—"}</div>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-[#0F2540]">
                    キャメルワークス株式会社
                  </div>
                  <div className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                    <div>代表取締役 佐藤 健一</div>
                    <div>承認状況：{ORDER_APPROVAL_META[printOrder.approval_status].label}</div>
                    {printOrder.approved_by_name && (
                      <div>承認者：{printOrder.approved_by_name}</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-6 rounded-lg border-2 border-[#0F2540] bg-slate-50 px-5 py-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-bold text-[#0F2540]">
                    ご注文金額合計（税込）
                  </span>
                  <span className="tabular-nums text-2xl font-extrabold text-[#0F2540]">
                    {formatYen(applyTax(printOrder.order_amount, true), false)} -
                  </span>
                </div>
                <div className="mt-1 flex justify-end gap-4 tabular-nums text-xs text-slate-600">
                  <span>税抜金額：{formatYen(printOrder.order_amount, false)}</span>
                  <span>
                    消費税(10%)：
                    {formatYen(
                      applyTax(printOrder.order_amount, true) - printOrder.order_amount,
                      false
                    )}
                  </span>
                </div>
              </div>

              <table className="mt-6 w-full border-collapse border border-slate-300 text-xs">
                <tbody>
                  <tr className="border-b border-slate-300">
                    <th className="w-36 bg-slate-100 px-3 py-2 text-left font-semibold">
                      工事名称
                    </th>
                    <td className="px-3 py-2 font-semibold">
                      {printOrder.project_code} {printOrder.project_name}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-300">
                    <th className="bg-slate-100 px-3 py-2 text-left font-semibold">
                      施工場所
                    </th>
                    <td className="px-3 py-2">{printOrder.project_address || "—"}</td>
                  </tr>
                  <tr className="border-b border-slate-300">
                    <th className="bg-slate-100 px-3 py-2 text-left font-semibold">
                      工種・注文内容
                    </th>
                    <td className="px-3 py-2">
                      【{printOrder.trade_name}】{printOrder.title}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-300">
                    <th className="bg-slate-100 px-3 py-2 text-left font-semibold">
                      工期・納期
                    </th>
                    <td className="tabular-nums px-3 py-2">
                      {printOrder.delivery_date || "別途工程表による"}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-300">
                    <th className="bg-slate-100 px-3 py-2 text-left font-semibold">
                      お支払条件
                    </th>
                    <td className="px-3 py-2">{printOrder.payment_terms}</td>
                  </tr>
                  <tr>
                    <th className="bg-slate-100 px-3 py-2 text-left font-semibold">
                      特記事項
                    </th>
                    <td className="px-3 py-2">{printOrder.notes || "—"}</td>
                  </tr>
                </tbody>
              </table>

              <p className="mt-5 text-[11px] text-slate-500">
                ※ 本書受領後、7日以内に注文請書へご記名・ご捺印のうえご返送くださいますようお願い申し上げます。
              </p>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
