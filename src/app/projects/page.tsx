"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Edit3,
  ExternalLink,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  formatPercent,
  formatYen,
  PROJECT_STATUS_META,
  type Project,
  type ProjectStatus,
} from "@/lib/types";

const CONSTRUCTION_TYPES = [
  "S造店舗新築",
  "店舗内装改修",
  "外壁・屋根改修",
  "RC造新築",
  "木造店舗・住宅新築",
  "その他工事",
];

const EMPTY_FORM = {
  name: "",
  address: "",
  client_name: "",
  client_contact: "",
  designer_name: "",
  construction_type: "S造店舗新築",
  status: "contracted" as ProjectStatus,
  start_date: "2027-02-01",
  end_date: "2027-06-30",
  contract_amount: "50000000",
  manager_user_id: "",
  progress_rate: "0",
  notes: "",
  template: "steel_store",
};

export default function ProjectsPage() {
  const { user, includeTax, orgUsers, showToast } = useApp();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("code_desc");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (statusFilter !== "all") params.set("status", statusFilter);
      params.set("sort", sort);
      const res = await fetch(`/api/projects?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, sort]);

  useEffect(() => {
    if (user) loadProjects();
  }, [user, loadProjects]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      manager_user_id: orgUsers.find((u) => u.role === "manager")?.id ?? orgUsers[0]?.id ?? "",
    });
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      address: p.address,
      client_name: p.client_name,
      client_contact: p.client_contact,
      designer_name: p.designer_name,
      construction_type: p.construction_type,
      status: p.status,
      start_date: p.start_date,
      end_date: p.end_date,
      contract_amount: String(p.contract_amount),
      manager_user_id: p.manager_user_id ?? "",
      progress_rate: String(p.progress_rate),
      notes: p.notes,
      template: "none",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId ? `/api/projects/${editingId}` : "/api/projects";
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
      if (editingId) {
        showToast("案件情報を更新しました");
      } else {
        showToast(
          `案件 ${data.project_code} を登録しました${
            data.created_budget_count > 0
              ? `（実行予算 ${data.created_budget_count} 工種＆初期タスクを自動生成）`
              : ""
          }`
        );
      }
      loadProjects();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Project) => {
    if (!confirm(`案件「${p.project_code} ${p.name}」をゴミ箱へ移動しますか？（設定画面から復元可能です）`)) {
      return;
    }
    const res = await fetch(`/api/projects/${p.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("案件をゴミ箱へ移動しました");
      loadProjects();
    }
  };

  const totalContract = projects.reduce((s, p) => s + p.contract_amount, 0);
  const totalProfit = projects.reduce((s, p) => s + (p.forecast_profit ?? 0), 0);

  return (
    <AppShell
      title="案件・現場管理"
      subtitle="案件登録を起点に、実行予算・見積依頼・発注・タスクを一元連動"
      actions={
        <button
          id="btn-new-project"
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1B3B6F]"
        >
          <Plus className="h-4 w-4" />
          新規案件を登録
        </button>
      }
    >
      {/* Filter & Summary Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="案件番号・工事名・発注者・住所で検索..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-[#1B3B6F] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="all">すべてのステータス</option>
            {Object.entries(PROJECT_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="code_desc">案件番号（新しい順）</option>
            <option value="code_asc">案件番号（古い順）</option>
            <option value="amount_desc">契約金額（高い順）</option>
            <option value="margin_asc">粗利率（低い順・要注意）</option>
            <option value="end_asc">竣工日（近い順）</option>
          </select>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div>
            <span className="text-slate-500">表示件数:</span>{" "}
            <span className="tabular-nums font-bold text-[#0F2540]">{projects.length}件</span>
          </div>
          <div>
            <span className="text-slate-500">請負計:</span>{" "}
            <span className="tabular-nums font-bold text-[#0F2540]">
              {formatYen(totalContract, includeTax)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">予測粗利計:</span>{" "}
            <span className="tabular-nums font-bold text-emerald-700">
              {formatYen(totalProfit, includeTax)}
            </span>
          </div>
        </div>
      </div>

      {/* Projects Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="px-4 py-3">案件番号 / 工事名称 / 住所</th>
                <th className="px-3 py-3">発注者 / 設計者</th>
                <th className="px-3 py-3">種別 / 担当</th>
                <th className="px-3 py-3">ステータス</th>
                <th className="px-3 py-3">工期 / 進捗</th>
                <th className="px-3 py-3 text-right">契約金額</th>
                <th className="px-3 py-3 text-right">予測原価</th>
                <th className="px-3 py-3 text-right">予測粗利（率）</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-500">
                    読み込み中...
                  </td>
                </tr>
              ) : projects.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-10 text-center text-slate-500">
                    該当する案件がありません。右上の「新規案件を登録」から追加してください。
                  </td>
                </tr>
              ) : (
                projects.map((p) => {
                  const st = PROJECT_STATUS_META[p.status] ?? PROJECT_STATUS_META.in_progress;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-[#0F2540]">
                            {p.project_code}
                          </span>
                          <Link
                            href={`/projects/${p.id}`}
                            className="font-bold text-[#0F2540] hover:text-[#1B3B6F] hover:underline"
                          >
                            {p.name}
                          </Link>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">{p.address || "住所未登録"}</div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="font-medium text-slate-800">{p.client_name || "—"}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          設計: {p.designer_name || "—"}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="font-medium text-slate-700">{p.construction_type}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          担当: {p.manager_name || "未割当"}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <span
                          className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${st.badgeClass}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="tabular-nums text-[11px] text-slate-700">
                          {p.start_date || "—"} 〜 {p.end_date || "—"}
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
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
                      <td className="tabular-nums px-3 py-3.5 text-right font-bold text-slate-900">
                        {formatYen(p.contract_amount, includeTax)}
                      </td>
                      <td className="tabular-nums px-3 py-3.5 text-right">
                        <div
                          className={
                            (p.budget_overrun ?? 0) > 0
                              ? "font-bold text-rose-600"
                              : "text-slate-700"
                          }
                        >
                          {formatYen(p.forecast_cost ?? 0, includeTax)}
                        </div>
                        {(p.budget_overrun ?? 0) > 0 && (
                          <div className="text-[10px] font-bold text-rose-600">
                            予算超過 +{formatYen(p.budget_overrun ?? 0, includeTax)}
                          </div>
                        )}
                      </td>
                      <td className="tabular-nums px-3 py-3.5 text-right">
                        <div className="font-bold text-emerald-700">
                          {formatYen(p.forecast_profit ?? 0, includeTax)}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600">
                          ({formatPercent(p.forecast_margin ?? 0)})
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            href={`/projects/${p.id}`}
                            title="案件詳細"
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F2540]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            title="編集"
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0F2540]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
                            title="削除（ゴミ箱）"
                            className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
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

      {/* Create / Edit Project Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#1B3B6F]" />
                <h2 className="text-base font-bold text-[#0F2540]">
                  {editingId ? "案件情報の編集" : "新規案件の登録（案件番号自動採番）"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-6 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    工事名称 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="例：〇〇ストア 柏インター店 新築工事"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1B3B6F] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">工事住所</label>
                  <input
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="千葉県柏市..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#1B3B6F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">発注者（施主）</label>
                  <input
                    value={form.client_name}
                    onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                    placeholder="株式会社〇〇"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#1B3B6F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">発注者担当者・連絡先</label>
                  <input
                    value={form.client_contact}
                    onChange={(e) => setForm({ ...form, client_contact: e.target.value })}
                    placeholder="山田様（03-xxxx-xxxx）"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#1B3B6F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">設計者・監理者</label>
                  <input
                    value={form.designer_name}
                    onChange={(e) => setForm({ ...form, designer_name: e.target.value })}
                    placeholder="〇〇一級建築士事務所"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#1B3B6F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">工事種別</label>
                  <select
                    value={form.construction_type}
                    onChange={(e) =>
                      setForm({ ...form, construction_type: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    {CONSTRUCTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">着工日</label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">竣工予定日</label>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    契約金額（税抜・円）
                  </label>
                  <input
                    type="number"
                    value={form.contract_amount}
                    onChange={(e) =>
                      setForm({ ...form, contract_amount: e.target.value })
                    }
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">担当者</label>
                  <select
                    value={form.manager_user_id}
                    onChange={(e) =>
                      setForm({ ...form, manager_user_id: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    {orgUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}（{u.title}）
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">案件ステータス</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as ProjectStatus })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    {Object.entries(PROJECT_STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    現在進捗率（0〜100%）
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.progress_rate}
                    onChange={(e) =>
                      setForm({ ...form, progress_rate: e.target.value })
                    }
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                {!editingId && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 sm:col-span-2">
                    <div className="mb-1.5 flex items-center gap-1.5 font-bold text-[#0F2540]">
                      <Sparkles className="h-4 w-4 text-[#1B3B6F]" />
                      一度入力→全連動テンプレート（実行予算枠＆初期タスク自動生成）
                    </div>
                    <select
                      value={form.template}
                      onChange={(e) => setForm({ ...form, template: e.target.value })}
                      className="w-full rounded-lg border border-sky-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                    >
                      <option value="steel_store">
                        S造店舗新築テンプレート（8工種の実行予算枠＋立上げタスクを自動生成）
                      </option>
                      <option value="interior_renovation">
                        店舗内装改修テンプレート（6工種の実行予算枠＋立上げタスクを自動生成）
                      </option>
                      <option value="none">テンプレートを使用しない（空のまま作成）</option>
                    </select>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">特記事項・メモ</label>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#1B3B6F] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0F2540] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1B3B6F] disabled:opacity-60"
                >
                  {saving ? "保存中..." : editingId ? "変更を保存" : "案件を登録"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
