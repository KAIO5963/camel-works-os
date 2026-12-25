"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CheckSquare,
  ClipboardCheck,
  Copy,
  FileText,
  HelpCircle,
  Plus,
  Printer,
  Shield,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import { getTodayJst, type FieldDocType, type FieldDocument, type Project } from "@/lib/types";

const DOC_TABS: { key: FieldDocType | "reminders"; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "daily_report", label: "工事日報", icon: FileText },
  { key: "weekly_report", label: "週間報告書(自動)", icon: Sparkles },
  { key: "rfi", label: "質疑書(RFI)", icon: HelpCircle },
  { key: "checklist", label: "施工チェックリスト", icon: CheckSquare },
  { key: "safety_doc", label: "安全・新規入場書類", icon: Shield },
  { key: "handover_doc", label: "竣工書類", icon: ClipboardCheck },
  { key: "reminders", label: "リマインド＆定型メール", icon: Bell },
];

export default function DocumentsPage() {
  const { user, showToast } = useApp();
  const [docs, setDocs] = useState<FieldDocument[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [alerts, setAlerts] = useState<
    { id: string; severity: string; category: string; title: string; detail: string; href: string }[]
  >([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<FieldDocType | "reminders">("daily_report");
  const [projectFilter, setProjectFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [printDoc, setPrintDoc] = useState<FieldDocument | null>(null);

  const [form, setForm] = useState({
    project_id: "prj_01",
    title: "",
    doc_date: getTodayJst(),
    weather: "晴れ",
    workers_count: "10",
    bodyText: "",
    safetyText: "KY活動実施・フルハーネス着用確認済",
    recipient: "",
    notes: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (projectFilter !== "all") params.set("projectId", projectFilter);
      if (tab !== "reminders") params.set("docType", tab);

      const [dRes, pRes, dashRes] = await Promise.all([
        fetch(`/api/documents?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/dashboard", { cache: "no-store" }),
      ]);
      if (dRes.ok) setDocs((await dRes.json()).documents ?? []);
      if (pRes.ok) setProjects((await pRes.json()).projects ?? []);
      if (dashRes.ok) setAlerts((await dashRes.json()).alerts ?? []);
    } finally {
      setLoading(false);
    }
  }, [projectFilter, tab]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  const generateWeekly = async () => {
    const targetPrj = projectFilter !== "all" ? projectFilter : projects[0]?.id ?? "prj_01";
    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate_weekly", project_id: targetPrj }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(`週間報告書 ${d.doc_number} をDB実績から自動作成しました`);
      setTab("weekly_report");
      loadData();
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    let content: Record<string, unknown> = {};
    if (tab === "daily_report") {
      content = {
        trades: [{ vendor: "入場協力業者", trade: "施工一式", count: Number(form.workers_count) || 0, work: form.bodyText }],
        safety: form.safetyText,
        next_plan: form.notes,
      };
    } else if (tab === "rfi") {
      content = { recipient: form.recipient || "設計監理者 御中", question: form.bodyText, answer: "", due_date: form.doc_date };
    } else {
      const lines = form.bodyText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      content = {
        items: (lines.length > 0 ? lines : ["確認項目1", "確認項目2"]).map((label, idx) => ({
          id: `i_${idx}`,
          label,
          checked: false,
        })),
      };
    }

    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_id: form.project_id,
        doc_type: tab === "reminders" ? "daily_report" : tab,
        title: form.title,
        doc_date: form.doc_date,
        weather: form.weather,
        workers_count: form.workers_count,
        content,
        notes: form.notes,
      }),
    });
    if (res.ok) {
      setModalOpen(false);
      showToast("帳票・書類を作成しました");
      loadData();
    }
  };

  const toggleCheckItem = async (doc: FieldDocument, itemId: string) => {
    let parsed: { items?: { id: string; label: string; checked: boolean }[] } = {};
    try {
      parsed = JSON.parse(doc.content_json || "{}");
    } catch {
      return;
    }
    const items = (parsed.items ?? []).map((it) =>
      it.id === itemId ? { ...it, checked: !it.checked } : it
    );
    const allDone = items.length > 0 && items.every((it) => it.checked);
    await fetch(`/api/documents/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: { ...parsed, items },
        status: allDone ? "completed" : "in_progress",
      }),
    });
    loadData();
  };

  const answerRfi = async (doc: FieldDocument) => {
    let parsed: { recipient?: string; question?: string; answer?: string; due_date?: string } = {};
    try {
      parsed = JSON.parse(doc.content_json || "{}");
    } catch {
      // ignore
    }
    const ans = prompt("設計者・施主からの回答内容を入力してください：", parsed.answer || "");
    if (ans === null) return;
    await fetch(`/api/documents/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: { ...parsed, answer: ans }, status: "answered" }),
    });
    showToast("質疑書の回答を記録しました");
    loadData();
  };

  const handleDelete = async (doc: FieldDocument) => {
    if (!confirm(`「${doc.title}」を削除しますか？`)) return;
    await fetch(`/api/documents/${doc.id}`, { method: "DELETE" });
    showToast("削除しました");
    loadData();
  };

  const copyReminderMail = async (a: { category: string; title: string; detail: string }) => {
    const body = `件名：【ご確認のお願い（${a.category}）】${a.title}\n\nいつも大変お世話になっております。\nキャメルワークス株式会社でございます。\n\n下記件につきまして進捗・ご対応状況の確認をお願い申し上げます。\n■ 対象：${a.title}\n■ 内容：${a.detail}\n\nお手数をおかけいたしますが、ご確認のほどよろしくお願いいたします。`;
    await navigator.clipboard.writeText(body);
    showToast("定型リマインドメール文面をコピーしました");
  };

  return (
    <AppShell
      title="現場帳票・安全/竣工書類・リマインド自動化"
      subtitle="工事日報・週間報告自動作成・質疑書・チェックリスト・グリーンファイル・リマインド通知を一元管理"
      actions={
        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={generateWeekly}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B3B6F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F2540]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            週間報告書を自動作成
          </button>
          {tab !== "reminders" && (
            <button
              type="button"
              onClick={() => {
                setForm({
                  project_id: projectFilter !== "all" ? projectFilter : projects[0]?.id ?? "prj_01",
                  title: "",
                  doc_date: getTodayJst(),
                  weather: "晴れ",
                  workers_count: "10",
                  bodyText: "",
                  safetyText: "KY活動実施・フルハーネス着用確認済",
                  recipient: "",
                  notes: "",
                });
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
            >
              <Plus className="h-4 w-4" />
              新規作成
            </button>
          )}
        </div>
      }
    >
      {/* Tabs + Project Filter */}
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold shadow-xs">
          {DOC_TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                  tab === t.key ? "bg-[#0F2540] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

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
      </div>

      {tab === "reminders" ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-bold text-[#0F2540]">
            自動リマインド通知＆定型メール生成センター（要対応 {alerts.length} 件）
          </div>
          <div className="divide-y divide-slate-100">
            {alerts.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        a.severity === "critical"
                          ? "bg-rose-100 text-rose-700"
                          : a.severity === "warning"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      {a.category}
                    </span>
                    <span className="font-bold text-slate-900">{a.title}</span>
                  </div>
                  <p className="mt-1 text-slate-600">{a.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyReminderMail(a)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2540] hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  督促・確認メール文面コピー
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          読み込み中...
        </div>
      ) : docs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          このカテゴリの帳票はまだありません。右上のボタンから作成できます。
        </div>
      ) : (
        <div className="space-y-4">
          {docs.map((doc) => {
            let parsed: Record<string, unknown> = {};
            try {
              parsed = JSON.parse(doc.content_json || "{}");
            } catch {
              parsed = {};
            }
            const checklistItems = Array.isArray(parsed.items)
              ? (parsed.items as { id: string; label: string; checked: boolean }[])
              : null;

            return (
              <div key={doc.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums rounded bg-[#0F2540] px-2 py-0.5 text-[10px] font-bold text-white">
                        {doc.doc_number}
                      </span>
                      <span className="text-xs font-semibold text-[#1B3B6F]">
                        {doc.project_code} {doc.project_name}
                      </span>
                      <span className="tabular-nums text-[11px] text-slate-500">
                        作成日: {doc.doc_date} ／ 作成者: {doc.created_by_name}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-[#0F2540]">{doc.title}</h3>
                  </div>

                  <div className="no-print flex items-center gap-1.5">
                    {doc.doc_type === "rfi" && (
                      <button
                        type="button"
                        onClick={() => answerRfi(doc)}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        回答を記録
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPrintDoc(doc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      印刷/PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(doc)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Type-specific rich content */}
                {doc.doc_type === "daily_report" && (
                  <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3.5 text-xs">
                    <div className="flex flex-wrap gap-4 font-semibold text-slate-700">
                      <span>天候: {doc.weather || "—"}</span>
                      <span>入場作業員合計: {doc.workers_count} 名</span>
                    </div>
                    {Array.isArray(parsed.trades) &&
                      (parsed.trades as { vendor: string; trade: string; count: number; work: string }[]).map(
                        (tr, idx) => (
                          <div key={idx} className="rounded border border-slate-200 bg-white px-3 py-2">
                            <span className="font-bold text-[#0F2540]">{tr.vendor}</span>（{tr.trade}・{tr.count}名）：{tr.work}
                          </div>
                        )
                      )}
                    {Boolean(parsed.safety) && (
                      <div className="text-slate-600">安全・KY事項: {String(parsed.safety)}</div>
                    )}
                  </div>
                )}

                {doc.doc_type === "weekly_report" && (
                  <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3.5 text-xs md:grid-cols-2">
                    <div>
                      <div className="font-bold text-[#0F2540]">今週の完了事項</div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-700">
                        {((parsed.done_tasks as string[]) ?? []).map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="font-bold text-[#0F2540]">次週の予定・要対応事項</div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-700">
                        {((parsed.next_tasks as string[]) ?? []).map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {doc.doc_type === "rfi" && (
                  <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3.5 text-xs">
                    <div className="font-semibold text-slate-600">
                      宛先: {String(parsed.recipient ?? "設計者 御中")}
                    </div>
                    <div className="rounded border border-slate-200 bg-white p-2.5 text-slate-800">
                      <span className="font-bold text-[#0F2540]">【質疑】</span>
                      {String(parsed.question ?? "")}
                    </div>
                    <div className="rounded border border-emerald-200 bg-emerald-50/50 p-2.5 text-slate-800">
                      <span className="font-bold text-emerald-800">【回答】</span>
                      {String(parsed.answer || "未回答（回答待ち）")}
                    </div>
                  </div>
                )}

                {checklistItems && (
                  <div className="mt-3 space-y-1.5">
                    {checklistItems.map((it) => (
                      <label
                        key={it.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs hover:bg-slate-100"
                      >
                        <input
                          type="checkbox"
                          checked={it.checked}
                          onChange={() => toggleCheckItem(doc, it.id)}
                          className="h-4 w-4 accent-[#0F2540]"
                        />
                        <span className={it.checked ? "text-slate-400 line-through" : "font-medium text-slate-800"}>
                          {it.label}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-bold text-[#0F2540]">現場帳票の新規作成</h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 p-6 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">対象現場</label>
                <select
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
                <label className="mb-1 block font-semibold text-slate-700">タイトル</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              {tab === "daily_report" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">天候</label>
                    <input
                      value={form.weather}
                      onChange={(e) => setForm({ ...form, weather: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">入場作業員数</label>
                    <input
                      type="number"
                      value={form.workers_count}
                      onChange={(e) => setForm({ ...form, workers_count: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                </div>
              )}
              {tab === "rfi" && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">提出先（設計者・施主）</label>
                  <input
                    value={form.recipient}
                    onChange={(e) => setForm({ ...form, recipient: e.target.value })}
                    placeholder="〇〇建築設計事務所 御中"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  {tab === "daily_report"
                    ? "本日の作業内容"
                    : tab === "rfi"
                    ? "質疑内容"
                    : "チェック項目（1行ごとに1項目）"}
                </label>
                <textarea
                  required
                  rows={5}
                  value={form.bodyText}
                  onChange={(e) => setForm({ ...form, bodyText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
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
                  保存
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Print Preview Modal */}
      {printDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-7 shadow-2xl">
            <div className="no-print mb-4 flex justify-between border-b border-slate-200 pb-3">
              <span className="font-bold text-[#0F2540]">帳票プレビュー</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg bg-[#0F2540] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  印刷 / PDF保存
                </button>
                <button
                  type="button"
                  onClick={() => setPrintDoc(null)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                >
                  閉じる
                </button>
              </div>
            </div>
            <div className="border-b-2 border-[#0F2540] pb-3">
              <div className="text-xs text-slate-500">{printDoc.doc_number} ／ {printDoc.doc_date}</div>
              <h2 className="mt-1 text-xl font-bold text-[#0F2540]">{printDoc.title}</h2>
              <div className="mt-1 text-xs text-slate-600">
                現場：{printDoc.project_code} {printDoc.project_name} ／ キャメルワークス株式会社（作成：{printDoc.created_by_name}）
              </div>
            </div>
            <pre className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-800">
              {printDoc.content_json}
            </pre>
            {printDoc.notes && (
              <div className="mt-3 text-xs text-slate-600">備考：{printDoc.notes}</div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
