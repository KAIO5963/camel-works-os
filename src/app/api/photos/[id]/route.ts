import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { execute } from "@/lib/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;
  const body = await request.json();

  execute(
    `UPDATE construction_photos SET
       location_name = COALESCE(?, location_name),
       phase = COALESCE(?, phase),
       caption = COALESCE(?, caption),
       ai_comment = COALESCE(?, ai_comment)
     WHERE id = ? AND organization_id = ?`,
    body.location_name !== undefined ? String(body.location_name) : null,
    body.phase !== undefined ? String(body.phase) : null,
    body.caption !== undefined ? String(body.caption) : null,
    body.ai_comment !== undefined ? String(body.ai_comment) : null,
    id,
    user.organization_id
  );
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
    `UPDATE construction_photos SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );
  return NextResponse.json({ ok: true });
}
