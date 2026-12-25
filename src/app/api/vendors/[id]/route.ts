import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = queryOne<{ id: string; company_name: string }>(
    `SELECT id, company_name FROM vendors WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "協力業者が見つかりません。" }, { status: 404 });
  }

  const body = await request.json();
  execute(
    `UPDATE vendors SET
       company_name = COALESCE(?, company_name),
       contact_name = COALESCE(?, contact_name),
       phone = COALESCE(?, phone),
       email = COALESCE(?, email),
       trades_json = COALESCE(?, trades_json),
       service_area = COALESCE(?, service_area),
       payment_terms = COALESCE(?, payment_terms),
       invoice_number = COALESCE(?, invoice_number),
       license_info = COALESCE(?, license_info),
       quality_rating = COALESCE(?, quality_rating),
       speed_rating = COALESCE(?, speed_rating),
       notes = COALESCE(?, notes),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.company_name !== undefined ? String(body.company_name) : null,
    body.contact_name !== undefined ? String(body.contact_name) : null,
    body.phone !== undefined ? String(body.phone) : null,
    body.email !== undefined ? String(body.email) : null,
    Array.isArray(body.trades) ? JSON.stringify(body.trades) : null,
    body.service_area !== undefined ? String(body.service_area) : null,
    body.payment_terms !== undefined ? String(body.payment_terms) : null,
    body.invoice_number !== undefined ? String(body.invoice_number) : null,
    body.license_info !== undefined ? String(body.license_info) : null,
    body.quality_rating !== undefined ? Math.max(1, Math.min(5, toInt(body.quality_rating, 4))) : null,
    body.speed_rating !== undefined ? Math.max(1, Math.min(5, toInt(body.speed_rating, 4))) : null,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "vendor",
    entityId: id,
    summary: `協力業者「${body.company_name ?? existing.company_name}」を更新`,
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

  const existing = queryOne<{ id: string; company_name: string }>(
    `SELECT id, company_name FROM vendors WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "協力業者が見つかりません。" }, { status: 404 });
  }

  execute(
    `UPDATE vendors SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "DELETE",
    entityType: "vendor",
    entityId: id,
    summary: `協力業者「${existing.company_name}」をゴミ箱へ移動`,
  });

  return NextResponse.json({ ok: true });
}
