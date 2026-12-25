import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute } from "@/lib/db";
import { logAudit } from "@/lib/auth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;
  const body = await request.json();

  execute(
    `UPDATE field_documents SET
       title = COALESCE(?, title),
       status = COALESCE(?, status),
       weather = COALESCE(?, weather),
       workers_count = COALESCE(?, workers_count),
       content_json = COALESCE(?, content_json),
       notes = COALESCE(?, notes),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.title !== undefined ? String(body.title) : null,
    body.status !== undefined ? String(body.status) : null,
    body.weather !== undefined ? String(body.weather) : null,
    body.workers_count !== undefined ? toInt(body.workers_count) : null,
    body.content !== undefined
      ? JSON.stringify(body.content)
      : body.content_json !== undefined
      ? String(body.content_json)
      : null,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "field_document",
    entityId: id,
    summary: `現場帳票（ID: ${id}）を更新`,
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

  execute(
    `UPDATE field_documents SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );
  return NextResponse.json({ ok: true });
}
