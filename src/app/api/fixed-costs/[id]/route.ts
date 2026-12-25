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
    `UPDATE fixed_costs SET
       name = COALESCE(?, name),
       category = COALESCE(?, category),
       monthly_amount = COALESCE(?, monthly_amount),
       pay_day = COALESCE(?, pay_day),
       active = COALESCE(?, active),
       notes = COALESCE(?, notes)
     WHERE id = ? AND organization_id = ?`,
    body.name !== undefined ? String(body.name) : null,
    body.category !== undefined ? String(body.category) : null,
    body.monthly_amount !== undefined ? toInt(body.monthly_amount) : null,
    body.pay_day !== undefined ? toInt(body.pay_day) : null,
    body.active !== undefined ? (body.active ? 1 : 0) : null,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "fixed_cost",
    entityId: id,
    summary: `固定費（ID: ${id}）を更新`,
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
    `DELETE FROM fixed_costs WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "DELETE",
    entityType: "fixed_cost",
    entityId: id,
    summary: `固定費（ID: ${id}）を削除`,
  });

  return NextResponse.json({ ok: true });
}
