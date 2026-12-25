import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { execute, newId, queryAll } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { getTodayJst } from "@/lib/types";

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") ?? "";
  const status = searchParams.get("status") ?? "";
  const dueFilter = searchParams.get("due") ?? "";
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const today = getTodayJst();

  let tasks = queryAll<{
    id: string;
    organization_id: string;
    project_id: string | null;
    project_code: string | null;
    project_name: string | null;
    assignee_user_id: string | null;
    assignee_name: string | null;
    title: string;
    category: string;
    priority: string;
    status: string;
    due_date: string;
    source_type: string;
    source_id: string | null;
    notes: string;
    created_at: string;
    updated_at: string;
  }>(
    `SELECT t.*, p.project_code, p.name AS project_name, u.name AS assignee_name
     FROM tasks t
     LEFT JOIN projects p ON p.id = t.project_id
     LEFT JOIN users u ON u.id = t.assignee_user_id
     WHERE t.organization_id = ? AND t.deleted_at IS NULL
     ORDER BY CASE t.status WHEN 'done' THEN 2 ELSE 1 END,
              CASE WHEN t.due_date = '' THEN '9999-99-99' ELSE t.due_date END ASC,
              CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC`,
    user.organization_id
  );

  if (projectId && projectId !== "all") {
    tasks = tasks.filter((t) => t.project_id === projectId);
  }
  if (status && status !== "all") {
    if (status === "open") {
      tasks = tasks.filter((t) => t.status !== "done");
    } else {
      tasks = tasks.filter((t) => t.status === status);
    }
  }
  if (dueFilter === "overdue") {
    tasks = tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < today);
  } else if (dueFilter === "today") {
    tasks = tasks.filter((t) => t.status !== "done" && t.due_date === today);
  }
  if (q) {
    tasks = tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.project_name ?? "").toLowerCase().includes(q) ||
        (t.assignee_name ?? "").toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ tasks, today });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const title = String(body.title ?? "").trim();
    if (!title) {
      return NextResponse.json({ error: "タスク名を入力してください。" }, { status: 400 });
    }
    const id = newId("tsk");

    execute(
      `INSERT INTO tasks (
        id, organization_id, project_id, assignee_user_id, title,
        category, priority, status, due_date, source_type, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?)`,
      id,
      user.organization_id,
      body.project_id || null,
      body.assignee_user_id || user.id,
      title,
      String(body.category || "現場管理"),
      String(body.priority || "medium"),
      String(body.status || "todo"),
      String(body.due_date || getTodayJst()),
      String(body.notes ?? "")
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "task",
      entityId: id,
      summary: `タスク「${title}」を登録`,
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    console.error("Create task error:", err);
    return NextResponse.json({ error: "タスクの登録に失敗しました。" }, { status: 500 });
  }
}
