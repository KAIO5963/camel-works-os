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

  const existing = queryOne<{ id: string; item_name: string }>(
    `SELECT id, item_name FROM budget_items WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "予算明細が見つかりません。" }, { status: 404 });
  }

  const body = await request.json();
  execute(
    `UPDATE budget_items SET
       trade_category_id = COALESCE(?, trade_category_id),
       item_name = COALESCE(?, item_name),
       contract_allocation = COALESCE(?, contract_allocation),
       initial_budget = COALESCE(?, initial_budget),
       revised_budget = COALESCE(?, revised_budget),
       estimated_unordered = COALESCE(?, estimated_unordered),
       billed_amount = COALESCE(?, billed_amount),
       paid_amount = COALESCE(?, paid_amount),
       notes = COALESCE(?, notes),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.trade_category_id !== undefined ? String(body.trade_category_id) : null,
    body.item_name !== undefined ? String(body.item_name) : null,
    body.contract_allocation !== undefined ? toInt(body.contract_allocation) : null,
    body.initial_budget !== undefined ? toInt(body.initial_budget) : null,
    body.revised_budget !== undefined ? toInt(body.revised_budget) : null,
    body.estimated_unordered !== undefined ? toInt(body.estimated_unordered) : null,
    body.billed_amount !== undefined ? toInt(body.billed_amount) : null,
    body.paid_amount !== undefined ? toInt(body.paid_amount) : null,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "budget_item",
    entityId: id,
    summary: `実行予算明細「${body.item_name ?? existing.item_name}」を更新`,
    diff: body,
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

  const existing = queryOne<{ id: string; item_name: string }>(
    `SELECT id, item_name FROM budget_items WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "予算明細が見つかりません。" }, { status: 404 });
  }

  execute(
    `UPDATE budget_items SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "DELETE",
    entityType: "budget_item",
    entityId: id,
    summary: `実行予算明細「${existing.item_name}」をゴミ箱へ移動`,
  });

  return NextResponse.json({ ok: true });
}
