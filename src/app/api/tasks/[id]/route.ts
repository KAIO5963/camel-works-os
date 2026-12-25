import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { execute, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = queryOne<{ id: string; title: string }>(
    `SELECT id, title FROM tasks WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "タスクが見つかりません。" }, { status: 404 });
  }

  const body = await request.json();
  execute(
    `UPDATE tasks SET
       project_id = CASE WHEN ? = 1 THEN ? ELSE project_id END,
       assignee_user_id = COALESCE(?, assignee_user_id),
       title = COALESCE(?, title),
       category = COALESCE(?, category),
       priority = COALESCE(?, priority),
       status = COALESCE(?, status),
       due_date = COALESCE(?, due_date),
       notes = COALESCE(?, notes),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.project_id !== undefined ? 1 : 0,
    body.project_id || null,
    body.assignee_user_id !== undefined ? body.assignee_user_id : null,
    body.title !== undefined ? String(body.title) : null,
    body.category !== undefined ? String(body.category) : null,
    body.priority !== undefined ? String(body.priority) : null,
    body.status !== undefined ? String(body.status) : null,
    body.due_date !== undefined ? String(body.due_date) : null,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "task",
    entityId: id,
    summary: `タスク「${body.title ?? existing.title}」を更新${body.status ? `（ステータス: ${body.status}）` : ""}`,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = queryOne<{ id: string; title: string }>(
    `SELECT id, title FROM tasks WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "タスクが見つかりません。" }, { status: 404 });
  }

  execute(
    `UPDATE tasks SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "DELETE",
    entityType: "task",
    entityId: id,
    summary: `タスク「${existing.title}」をゴミ箱へ移動`,
  });

  return NextResponse.json({ ok: true });
}
