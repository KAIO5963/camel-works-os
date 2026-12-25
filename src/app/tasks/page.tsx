"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  getTodayJst,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  type Project,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/types";

const CATEGORIES = [
  "現場管理",
  "見積依頼",
  "発注管理",
  "発注承認",
  "原価・追加変更",
  "品質管理",
  "安全管理",
  "書類手続",
  "経理・支払",
];

export default function TasksPage() {
  const { user, orgUsers, showToast } = useApp();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [today, setToday] = useState(getTodayJst());
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<"open" | "overdue" | "today" | "done" | "all">("open");
  const [projectFilter, setProjectFilter] = useState("all");
  const [q, setQ] = useState("");

  // One-handed Quick Add Form
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [category, setCategory] = useState("現場管理");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueDate, setDueDate] = useState(getTodayJst());

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (projectFilter !== "all") params.set("projectId", projectFilter);
      if (tab === "open") params.set("status", "open");
      else if (tab === "done") params.set("status", "done");
      else if (tab === "overdue") params.set("due", "overdue");
      else if (tab === "today") params.set("due", "today");
      if (q) params.set("q", q);

      const [tRes, pRes] = await Promise.all([
        fetch(`/api/tasks?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
      ]);
      if (tRes.ok) {
        const td = await tRes.json();
        setTasks(td.tasks ?? []);
        if (td.today) setToday(td.today);
      }
      if (pRes.ok) {
        setProjects((await pRes.json()).projects ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [tab, projectFilter, q]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  useEffect(() => {
    if (user && !assigneeId) setAssigneeId(user.id);
  }, [user, assigneeId]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        project_id: projectId || null,
        assignee_user_id: assigneeId || user?.id,
        category,
        priority,
        due_date: dueDate,
      }),
    });
    if (res.ok) {
      setTitle("");
      showToast("タスクを追加しました");
      loadData();
    }
  };

  const toggleDone = async (task: Task) => {
    const nextStatus: TaskStatus = task.status === "done" ? "todo" : "done";
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      showToast(nextStatus === "done" ? "タスクを完了しました" : "タスクを未完了に戻しました");
      loadData();
    }
  };

  const changeStatus = async (task: Task, status: TaskStatus) => {
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      loadData();
    }
  };

  const handleDelete = async (task: Task) => {
    if (!confirm(`タスク「${task.title}」をゴミ箱へ移動しますか？`)) return;
    const res = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("タスクをゴミ箱へ移動しました");
      loadData();
    }
  };

  return (
    <AppShell
      title="タスク管理（現場片手操作対応）"
      subtitle="自動逆算された発注期限タスク・承認タスク・現場タスクを一元管理しワンタップ完了"
    >
      {/* One-handed Quick Add Card */}
      <form
        onSubmit={handleQuickAdd}
        className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            id="quick-task-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="新しいタスクを素早く入力（例：〇〇店 生コン打設前の配筋検査立会）"
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#1B3B6F] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F2540] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
          >
            <Plus className="h-4 w-4" />
            クイック追加
          </button>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          >
            <option value="">全社共通（現場指定なし）</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_code} {p.name}
              </option>
            ))}
          </select>
          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          >
            {orgUsers.map((u) => (
              <option key={u.id} value={u.id}>
                担当: {u.name}
              </option>
            ))}
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          >
            <option value="high">優先度：高</option>
            <option value="medium">優先度：中</option>
            <option value="low">優先度：低</option>
          </select>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          />
        </div>
      </form>

      {/* Filter Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-white p-1 text-xs font-semibold shadow-xs">
          {(
            [
              ["open", "未完了"],
              ["overdue", "期限超過"],
              ["today", "本日"],
              ["done", "完了済"],
              ["all", "すべて"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-md px-3 py-1.5 transition ${
                tab === k
                  ? "bg-[#0F2540] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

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
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="タスク検索..."
              className="rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Touch-friendly Task Cards */}
      <div className="space-y-2.5">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            読み込み中...
          </div>
        ) : tasks.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
            該当するタスクはありません。
          </div>
        ) : (
          tasks.map((t) => {
            const isOverdue = t.status !== "done" && t.due_date && t.due_date < today;
            const isToday = t.status !== "done" && t.due_date === today;
            const prio = TASK_PRIORITY_META[t.priority];
            return (
              <div
                key={t.id}
                className={`flex items-start gap-3 rounded-xl border bg-white p-4 shadow-xs transition ${
                  isOverdue
                    ? "border-rose-200 bg-rose-50/30"
                    : t.status === "done"
                    ? "border-slate-200 opacity-70"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleDone(t)}
                  aria-label="完了切替"
                  className="mt-0.5 shrink-0 p-1 text-slate-400 hover:text-emerald-600"
                >
                  {t.status === "done" ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                  ) : (
                    <Circle className="h-6 w-6" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${prio.badgeClass}`}
                    >
                      優先:{prio.label}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                      {t.category}
                    </span>
                    {t.source_type === "rfq" && (
                      <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                        自動逆算連動
                      </span>
                    )}
                    {t.project_name && (
                      <span className="truncate text-[11px] font-medium text-[#1B3B6F]">
                        {t.project_code} {t.project_name}
                      </span>
                    )}
                  </div>

                  <div
                    className={`mt-1.5 text-sm font-bold ${
                      t.status === "done"
                        ? "text-slate-500 line-through"
                        : "text-slate-900"
                    }`}
                  >
                    {t.title}
                  </div>

                  {t.notes && (
                    <p className="mt-1 text-xs text-slate-600">{t.notes}</p>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span
                      className={`inline-flex items-center gap-1 tabular-nums font-semibold ${
                        isOverdue
                          ? "text-rose-600"
                          : isToday
                          ? "text-sky-700"
                          : "text-slate-600"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      期限: {t.due_date || "未設定"}
                      {isOverdue ? "（期限超過）" : isToday ? "（本日）" : ""}
                    </span>
                    <span>担当: {t.assignee_name ?? "未割当"}</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <select
                    value={t.status}
                    onChange={(e) => changeStatus(t, e.target.value as TaskStatus)}
                    className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                      TASK_STATUS_META[t.status].badgeClass
                    }`}
                  >
                    <option value="todo">未着手</option>
                    <option value="in_progress">進行中</option>
                    <option value="done">完了</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleDelete(t)}
                    className="rounded-md border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </AppShell>
  );
}
