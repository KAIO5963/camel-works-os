"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  GitBranch,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  addDays,
  diffDays,
  type Project,
  type ScheduleItem,
  type TradeCategory,
  type Vendor,
} from "@/lib/types";

interface Holiday {
  id: string;
  holiday_date: string;
  name: string;
}

export default function SchedulePage() {
  const { user, showToast } = useApp();
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [trades, setTrades] = useState<TradeCategory[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);

  const [projectId, setProjectId] = useState("prj_01");
  const [viewMode, setViewMode] = useState<"overall" | "monthly" | "weekly">("overall");
  const [windowStart, setWindowStart] = useState("2026-12-01");

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    trade_category_id: "tr_08",
    vendor_id: "",
    title: "",
    start_date: "2027-01-15",
    end_date: "2027-02-05",
    man_days: "30",
    predecessor_id: "",
    notes: "",
  });

  const [holidayModal, setHolidayModal] = useState(false);
  const [newHoliday, setNewHoliday] = useState({ holiday_date: "2027-03-20", name: "休工日" });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, pRes, tRes, vRes] = await Promise.all([
        fetch(`/api/schedule?projectId=${projectId}`, { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/trades", { cache: "no-store" }),
        fetch("/api/vendors", { cache: "no-store" }),
      ]);
      if (sRes.ok) {
        const d = await sRes.json();
        setItems(d.items ?? []);
        setHolidays(d.holidays ?? []);
      }
      if (pRes.ok) setProjects((await pRes.json()).projects ?? []);
      if (tRes.ok) setTrades((await tRes.json()).trades ?? []);
      if (vRes.ok) setVendors((await vRes.json()).vendors ?? []);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  const holidayMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const h of holidays) m.set(h.holiday_date, h.name);
    return m;
  }, [holidays]);

  // Compute timeline range based on viewMode
  const timeline = useMemo(() => {
    if (viewMode === "weekly") {
      return { start: windowStart, days: 14 };
    }
    if (viewMode === "monthly") {
      return { start: windowStart, days: 35 };
    }
    // Overall: span all project schedule items
    if (items.length === 0) return { start: "2026-10-01", days: 150 };
    const minStart = items.reduce((m, i) => (i.start_date < m ? i.start_date : m), items[0].start_date);
    const maxEnd = items.reduce((m, i) => (i.end_date > m ? i.end_date : m), items[0].end_date);
    return { start: minStart, days: Math.max(45, diffDays(minStart, maxEnd) + 5) };
  }, [viewMode, windowStart, items]);

  const dateHeaders = useMemo(() => {
    const arr: string[] = [];
    for (let i = 0; i < timeline.days; i++) {
      arr.push(addDays(timeline.start, i));
    }
    return arr;
  }, [timeline]);

  const shiftItem = async (item: ScheduleItem, deltaDays: number) => {
    const nextStart = addDays(item.start_date, deltaDays);
    const nextEnd = addDays(item.end_date, deltaDays);
    const res = await fetch(`/api/schedule/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ start_date: nextStart, end_date: nextEnd, cascade: true }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(
        `日程を ${deltaDays > 0 ? `+${deltaDays}` : deltaDays}日 移動しました${
          d.cascadedCount > 0 ? `（後続 ${d.cascadedCount} 工程を自動再計算）` : ""
        }${d.syncedRfqCount > 0 ? `（見積・発注期限 ${d.syncedRfqCount} 件を自動再逆算）` : ""}`
      );
      loadData();
    }
  };

  const updateProgress = async (item: ScheduleItem, progress_rate: number) => {
    await fetch(`/api/schedule/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ progress_rate, cascade: false }),
    });
    loadData();
  };

  const applyTemplate = async (template: string) => {
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "apply_template", project_id: projectId, template }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(`工程テンプレート（${d.created}工程・依存関係付）を一括生成しました`);
      loadData();
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, project_id: projectId }),
    });
    if (res.ok) {
      setAddOpen(false);
      showToast("工程を追加しました");
      loadData();
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_holiday", ...newHoliday }),
    });
    if (res.ok) {
      showToast(`休工日・祝日（${newHoliday.holiday_date} ${newHoliday.name}）を登録しました`);
      loadData();
    }
  };

  const handleDelete = async (item: ScheduleItem) => {
    if (!confirm(`工程「${item.title}」を削除しますか？`)) return;
    await fetch(`/api/schedule/${item.id}`, { method: "DELETE" });
    showToast("工程を削除しました");
    loadData();
  };

  const exportCsv = () => {
    const header = ["工程順", "工種", "工程名", "協力業者", "開始日", "終了日", "日数", "進捗(%)", "必要人工", "備考"];
    const rows = items.map((i, idx) => [
      idx + 1,
      i.trade_name ?? "",
      i.title,
      i.vendor_name ?? "",
      i.start_date,
      i.end_date,
      i.duration_days,
      i.progress_rate,
      i.man_days,
      i.notes,
    ]);
    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `camel-works-schedule-${projectId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("工程表CSV（Excel対応）をダウンロードしました");
  };

  const totalManDays = items.reduce((s, i) => s + i.man_days, 0);
  const avgProgress =
    items.length > 0
      ? Math.round(items.reduce((s, i) => s + i.progress_rate, 0) / items.length)
      : 0;
  const activeProject = projects.find((p) => p.id === projectId);

  return (
    <AppShell
      title="工程管理（ガントチャート・自動再計算）"
      subtitle="全体・月間・週間工程表 ／ 先行工程の日程変更で後続工程と発注逆算期限を自動再計算"
      actions={
        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHolidayModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Calendar className="h-3.5 w-3.5" />
            休日・祝日 ({holidays.length})
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Excel(CSV)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            PDF印刷
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
          >
            <Plus className="h-4 w-4" />
            工程追加
          </button>
        </div>
      }
    >
      {/* Top Toolbar */}
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0F2540]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_code} {p.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
            {(
              [
                ["overall", "全体工程表"],
                ["monthly", "月間工程表"],
                ["weekly", "週間工程表"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setViewMode(k)}
                className={`rounded-md px-3 py-1 ${
                  viewMode === k ? "bg-[#0F2540] text-white" : "text-slate-600"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {viewMode !== "overall" && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs">
              <button
                type="button"
                onClick={() =>
                  setWindowStart(addDays(windowStart, viewMode === "weekly" ? -7 : -15))
                }
                className="rounded p-1 hover:bg-slate-100"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="tabular-nums px-1 font-semibold text-slate-700">
                {windowStart}〜
              </span>
              <button
                type="button"
                onClick={() =>
                  setWindowStart(addDays(windowStart, viewMode === "weekly" ? 7 : 15))
                }
                className="rounded p-1 hover:bg-slate-100"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-[#1B3B6F]" />
            <span className="text-slate-500">延べ必要人工:</span>
            <span className="tabular-nums font-bold text-[#0F2540]">{totalManDays} 人工</span>
          </div>
          <div>
            <span className="text-slate-500">平均進捗:</span>{" "}
            <span className="tabular-nums font-bold text-emerald-700">{avgProgress}%</span>
          </div>
        </div>
      </div>

      {/* Empty state -> 1-click Template Generator */}
      {!loading && items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[#1B3B6F]" />
          <h3 className="mt-3 text-sm font-bold text-[#0F2540]">
            {activeProject?.name ?? "この現場"} にはまだ工程表がありません
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            工種別テンプレートから依存関係・必要人工付きの全体工程表をワンクリック生成できます。
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => applyTemplate("steel_store")}
              className="rounded-lg bg-[#0F2540] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
            >
              S造店舗新築 工程テンプレートを適用（8工程）
            </button>
            <button
              type="button"
              onClick={() => applyTemplate("interior_renovation")}
              className="rounded-lg border border-[#0F2540] px-4 py-2 text-xs font-semibold text-[#0F2540] hover:bg-slate-50"
            >
              店舗内装改修 工程テンプレートを適用（6工程）
            </button>
          </div>
        </div>
      ) : (
        /* Interactive Gantt Chart Table */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-600">
            <span className="font-bold text-[#0F2540]">{activeProject?.project_code} {activeProject?.name}</span>
            <span className="ml-3">※ 各行の「◀ / ▶」ボタンで開始日を±3日移動すると、依存関係のある後続工程（祝日・日曜回避）および見積依頼・発注期限が自動再計算されます。</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1160px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-[#0F2540] text-[11px] text-white">
                  <th className="w-64 px-3 py-2.5">工種 / 工程名 / 業者</th>
                  <th className="w-36 px-2 py-2.5">期間・日程調整</th>
                  <th className="w-16 px-2 py-2.5 text-center">人工</th>
                  <th className="w-20 px-2 py-2.5 text-center">進捗</th>
                  <th className="px-2 py-2.5">
                    <div className="flex items-center justify-between text-[10px] text-slate-200">
                      <span>{timeline.start}</span>
                      <span>
                        {viewMode === "overall"
                          ? "全体ガントチャート"
                          : viewMode === "monthly"
                          ? "月間スケジュール（35日）"
                          : "週間スケジュール（14日）"}
                      </span>
                      <span>{addDays(timeline.start, timeline.days - 1)}</span>
                    </div>
                  </th>
                  <th className="no-print w-10 px-2 py-2.5 text-center">削除</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const totalSpan = timeline.days;
                  const offsetStart =
                    Math.round(
                      (new Date(`${item.start_date}T00:00:00Z`).getTime() -
                        new Date(`${timeline.start}T00:00:00Z`).getTime()) /
                        86400000
                    );
                  const barDays = Math.max(1, diffDays(item.start_date, item.end_date));
                  const clampedLeft = Math.max(0, Math.min(100, (offsetStart / totalSpan) * 100));
                  const clampedRight = Math.max(
                    0,
                    Math.min(100, ((offsetStart + barDays) / totalSpan) * 100)
                  );
                  const barWidth = Math.max(0, clampedRight - clampedLeft);
                  const hasPred = Boolean(item.predecessor_id);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="border-r border-slate-100 px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          {hasPred && (
                            <span title="先行工程と依存連動中">
                              <GitBranch className="h-3 w-3 text-[#1B3B6F]" />
                            </span>
                          )}
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-[#0F2540]">
                            {item.trade_name || "一般"}
                          </span>
                        </div>
                        <div className="mt-0.5 font-bold text-slate-900">{item.title}</div>
                        <div className="text-[10px] text-slate-500">
                          {item.vendor_name || "業者未割当"}
                        </div>
                      </td>

                      <td className="border-r border-slate-100 px-2 py-2.5">
                        <div className="tabular-nums text-[10px] font-semibold text-slate-700">
                          {item.start_date.slice(5)} 〜 {item.end_date.slice(5)} ({item.duration_days}日)
                        </div>
                        <div className="no-print mt-1 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => shiftItem(item, -3)}
                            className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold hover:bg-slate-100"
                            title="3日前倒し（後続・逆算連動）"
                          >
                            ◀-3日
                          </button>
                          <button
                            type="button"
                            onClick={() => shiftItem(item, 3)}
                            className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold hover:bg-slate-100"
                            title="3日後ろ倒し（後続・逆算連動）"
                          >
                            +3日▶
                          </button>
                        </div>
                      </td>

                      <td className="tabular-nums border-r border-slate-100 px-2 py-2.5 text-center font-semibold text-slate-700">
                        {item.man_days}
                      </td>

                      <td className="border-r border-slate-100 px-2 py-2.5 text-center">
                        <select
                          value={item.progress_rate}
                          onChange={(e) => updateProgress(item, Number(e.target.value))}
                          className="tabular-nums rounded border border-slate-200 bg-white px-1 py-0.5 text-[11px] font-bold text-[#0F2540]"
                        >
                          {[0, 10, 25, 35, 50, 70, 85, 90, 100].map((v) => (
                            <option key={v} value={v}>
                              {v}%
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Gantt Bar Track */}
                      <td className="relative px-2 py-2.5">
                        <div className="relative h-7 w-full overflow-hidden rounded bg-slate-100">
                          {/* Holiday shading for weekly/monthly */}
                          {viewMode !== "overall" &&
                            dateHeaders.map((dt, idx) => {
                              const isHol =
                                holidayMap.has(dt) ||
                                new Date(`${dt}T00:00:00Z`).getUTCDay() === 0;
                              if (!isHol) return null;
                              return (
                                <div
                                  key={dt}
                                  title={holidayMap.get(dt) || "日曜休工"}
                                  className="absolute inset-y-0 bg-rose-100/60"
                                  style={{
                                    left: `${(idx / totalSpan) * 100}%`,
                                    width: `${100 / totalSpan}%`,
                                  }}
                                />
                              );
                            })}
                          {barWidth > 0 && (
                            <div
                              className={`absolute top-1 bottom-1 overflow-hidden rounded-sm shadow-xs ${
                                item.progress_rate === 100
                                  ? "bg-emerald-600"
                                  : "bg-[#1B3B6F]"
                              }`}
                              style={{
                                left: `${clampedLeft}%`,
                                width: `${Math.max(1.5, barWidth)}%`,
                              }}
                              title={`${item.title}: ${item.start_date}〜${item.end_date} (進捗${item.progress_rate}%)`}
                            >
                              <div
                                className="h-full bg-white/25"
                                style={{ width: `${item.progress_rate}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="no-print px-2 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Schedule Item Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-bold text-[#0F2540]">新規工程の追加</h2>
              <button type="button" onClick={() => setAddOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3.5 p-6 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">工程名称</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="例：サイン取付・駐車場ライン引き"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">工種</label>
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
                  <label className="mb-1 block font-semibold text-slate-700">担当業者</label>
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
                  <label className="mb-1 block font-semibold text-slate-700">開始日</label>
                  <input
                    required
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">終了日</label>
                  <input
                    required
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">先行工程（依存関係）</label>
                  <select
                    value={form.predecessor_id}
                    onChange={(e) => setForm({ ...form, predecessor_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="">なし</option>
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">必要人工（延べ）</label>
                  <input
                    type="number"
                    value={form.man_days}
                    onChange={(e) => setForm({ ...form, man_days: e.target.value })}
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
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

      {/* Holiday Settings Modal */}
      {holidayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2 font-bold text-[#0F2540]">
                <CalendarPlus className="h-4 w-4 text-[#1B3B6F]" />
                休工日・祝日設定（自動再計算でスキップ）
              </div>
              <button type="button" onClick={() => setHolidayModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="p-5 text-xs">
              <form onSubmit={handleAddHoliday} className="mb-4 flex gap-2">
                <input
                  required
                  type="date"
                  value={newHoliday.holiday_date}
                  onChange={(e) => setNewHoliday({ ...newHoliday, holiday_date: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
                <input
                  required
                  value={newHoliday.name}
                  onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })}
                  placeholder="祝日・休工名"
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F2540] px-3 py-1.5 font-semibold text-white"
                >
                  追加
                </button>
              </form>
              <div className="divide-y divide-slate-100">
                {holidays.map((h) => (
                  <div key={h.id} className="flex justify-between py-2">
                    <span className="tabular-nums font-semibold text-slate-800">{h.holiday_date}</span>
                    <span className="text-slate-600">{h.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
