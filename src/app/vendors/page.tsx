"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Edit3,
  Mail,
  Phone,
  Plus,
  Search,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import { formatYen, type TradeCategory, type Vendor } from "@/lib/types";

const EMPTY_VENDOR = {
  company_name: "",
  contact_name: "",
  phone: "",
  email: "",
  trades: [] as string[],
  service_area: "",
  payment_terms: "月末締め翌月末払い",
  invoice_number: "",
  license_info: "",
  quality_rating: 4,
  speed_rating: 4,
  notes: "",
};

function StarRow({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-3 w-3 ${
            n <= value ? "fill-amber-400 text-amber-400" : "text-slate-200"
          }`}
        />
      ))}
    </span>
  );
}

export default function VendorsPage() {
  const { user, includeTax, showToast } = useApp();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [trades, setTrades] = useState<TradeCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [tradeFilter, setTradeFilter] = useState("all");
  const [sort, setSort] = useState("name_asc");
  const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_VENDOR);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (tradeFilter !== "all") params.set("trade", tradeFilter);
      params.set("sort", sort);
      const [vRes, tRes] = await Promise.all([
        fetch(`/api/vendors?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/trades", { cache: "no-store" }),
      ]);
      if (vRes.ok) {
        const d = await vRes.json();
        setVendors(d.vendors ?? []);
      }
      if (tRes.ok) {
        const td = await tRes.json();
        setTrades(td.trades ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [q, tradeFilter, sort]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_VENDOR);
    setModalOpen(true);
  };

  const openEdit = (v: Vendor) => {
    setEditingId(v.id);
    setForm({
      company_name: v.company_name,
      contact_name: v.contact_name,
      phone: v.phone,
      email: v.email,
      trades: v.trades,
      service_area: v.service_area,
      payment_terms: v.payment_terms,
      invoice_number: v.invoice_number,
      license_info: v.license_info,
      quality_rating: v.quality_rating,
      speed_rating: v.speed_rating,
      notes: v.notes,
    });
    setModalOpen(true);
  };

  const toggleTrade = (tradeName: string) => {
    setForm((prev) => ({
      ...prev,
      trades: prev.trades.includes(tradeName)
        ? prev.trades.filter((t) => t !== tradeName)
        : [...prev.trades, tradeName],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId ? `/api/vendors/${editingId}` : "/api/vendors";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "保存に失敗しました", "error");
        return;
      }
      setModalOpen(false);
      showToast(editingId ? "協力業者情報を更新しました" : "協力業者を登録しました");
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (v: Vendor) => {
    if (!confirm(`協力業者「${v.company_name}」をゴミ箱へ移動しますか？`)) return;
    const res = await fetch(`/api/vendors/${v.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("協力業者をゴミ箱へ移動しました");
      if (selectedVendor?.id === v.id) setSelectedVendor(null);
      loadData();
    }
  };

  return (
    <AppShell
      title="協力業者管理"
      subtitle="対応工種・支払条件・インボイス登録番号・許可証・評価と過去発注実績を一元管理"
      actions={
        <button
          id="btn-new-vendor"
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1B3B6F]"
        >
          <Plus className="h-4 w-4" />
          協力業者を登録
        </button>
      }
    >
      {/* Filters */}
      <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="会社名・担当者・エリア・インボイス番号..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-[#1B3B6F] focus:outline-none"
          />
        </div>
        <select
          value={tradeFilter}
          onChange={(e) => setTradeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">すべての対応工種</option>
          {trades.map((t) => (
            <option key={t.id} value={t.name}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="name_asc">会社名順</option>
          <option value="amount_desc">累計発注実績（多い順）</option>
          <option value="rating_desc">総合評価（高い順）</option>
        </select>
      </div>

      {/* Main Split: Vendor Table + Quote/Order History Drawer */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div
          className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs ${
            selectedVendor ? "xl:col-span-8" : "xl:col-span-12"
          }`}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="px-4 py-3">会社名 / 連絡先</th>
                  <th className="px-3 py-3">対応工種 / エリア</th>
                  <th className="px-3 py-3">支払条件 / インボイス</th>
                  <th className="px-3 py-3">品質 / 速度</th>
                  <th className="px-3 py-3 text-right">過去発注実績</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      読み込み中...
                    </td>
                  </tr>
                ) : vendors.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-slate-500">
                      該当する協力業者がありません。
                    </td>
                  </tr>
                ) : (
                  vendors.map((v) => (
                    <tr
                      key={v.id}
                      onClick={() => setSelectedVendor(v)}
                      className={`cursor-pointer transition hover:bg-slate-50 ${
                        selectedVendor?.id === v.id ? "bg-sky-50/60" : ""
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-[#0F2540]">{v.company_name}</div>
                        <div className="mt-0.5 text-[11px] text-slate-600">
                          担当: {v.contact_name || "—"}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          {v.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" />
                              {v.phone}
                            </span>
                          )}
                          {v.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3" />
                              {v.email}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {v.trades.map((tr) => (
                            <span
                              key={tr}
                              className="rounded bg-[#0F2540]/8 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F2540]"
                            >
                              {tr}
                            </span>
                          ))}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          エリア: {v.service_area || "—"}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="font-medium text-slate-700">{v.payment_terms}</div>
                        <div className="tabular-nums mt-0.5 text-[11px] text-slate-500">
                          {v.invoice_number ? `登録番号: ${v.invoice_number}` : "インボイス未登録"}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className="w-7 text-slate-500">品質</span>
                          <StarRow value={v.quality_rating} />
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                          <span className="w-7 text-slate-500">速度</span>
                          <StarRow value={v.speed_rating} />
                        </div>
                      </td>
                      <td className="tabular-nums px-3 py-3.5 text-right">
                        <div className="font-bold text-[#0F2540]">
                          {formatYen(v.total_ordered_amount ?? 0, includeTax)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          発注 {v.order_count ?? 0}件 ／ 見積 {v.rfq_count ?? 0}件
                        </div>
                      </td>
                      <td
                        className="px-4 py-3.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(v)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(v)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Vendor Intelligence Panel */}
        {selectedVendor && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0F2540]">
                  {selectedVendor.company_name}
                </h3>
                <p className="text-xs text-slate-500">
                  担当: {selectedVendor.contact_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVendor(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 rounded-lg bg-slate-50 p-3 text-xs">
              <div>
                <span className="font-semibold text-slate-600">許可・資格:</span>{" "}
                <span className="text-slate-800">{selectedVendor.license_info || "未登録"}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-600">インボイス:</span>{" "}
                <span className="tabular-nums text-slate-800">
                  {selectedVendor.invoice_number || "未登録"}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-600">メモ:</span>{" "}
                <span className="text-slate-700">{selectedVendor.notes || "—"}</span>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 text-xs font-bold text-[#0F2540]">
                過去の見積単価・回答履歴
              </div>
              {!selectedVendor.recent_quotes || selectedVendor.recent_quotes.length === 0 ? (
                <p className="text-xs text-slate-500">見積回答履歴はまだありません。</p>
              ) : (
                <div className="space-y-2">
                  {selectedVendor.recent_quotes.map((qItem, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">
                          {qItem.trade_name}
                        </span>
                        <span className="tabular-nums font-bold text-[#0F2540]">
                          {formatYen(qItem.quoted_amount, includeTax)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {qItem.project_name}（施工 {qItem.work_start_date}）
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[#1B3B6F]" />
                <h2 className="text-base font-bold text-[#0F2540]">
                  {editingId ? "協力業者情報の編集" : "協力業者の新規登録"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-6 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    会社名 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    value={form.company_name}
                    onChange={(e) =>
                      setForm({ ...form, company_name: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">担当者名</label>
                  <input
                    value={form.contact_name}
                    onChange={(e) =>
                      setForm({ ...form, contact_name: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">電話番号</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">メールアドレス</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">対応エリア</label>
                  <input
                    value={form.service_area}
                    onChange={(e) =>
                      setForm({ ...form, service_area: e.target.value })
                    }
                    placeholder="一都三県・茨城"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">支払い条件</label>
                  <input
                    value={form.payment_terms}
                    onChange={(e) =>
                      setForm({ ...form, payment_terms: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    インボイス登録番号（適格請求書）
                  </label>
                  <input
                    value={form.invoice_number}
                    onChange={(e) =>
                      setForm({ ...form, invoice_number: e.target.value })
                    }
                    placeholder="T1234567890123"
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block font-semibold text-slate-700">
                    対応工種（複数選択可）
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {trades.map((t) => {
                      const active = form.trades.includes(t.name);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => toggleTrade(t.name)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition ${
                            active
                              ? "border-[#0F2540] bg-[#0F2540] text-white"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    保有資格・建設業許可情報
                  </label>
                  <input
                    value={form.license_info}
                    onChange={(e) =>
                      setForm({ ...form, license_info: e.target.value })
                    }
                    placeholder="千葉県知事許可（般-6）第xxxx号"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    施工品質評価（1〜5）
                  </label>
                  <select
                    value={form.quality_rating}
                    onChange={(e) =>
                      setForm({ ...form, quality_rating: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        ★ {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    対応速度評価（1〜5）
                  </label>
                  <select
                    value={form.speed_rating}
                    onChange={(e) =>
                      setForm({ ...form, speed_rating: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        ★ {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">備考・特徴</label>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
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
                  disabled={saving}
                  className="rounded-lg bg-[#0F2540] px-5 py-2 font-semibold text-white hover:bg-[#1B3B6F]"
                >
                  {saving ? "保存中..." : "保存"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
