import { NextResponse } from "next/server";
import { requireAuth, toInt, toNullableInt } from "@/lib/api-helpers";
import { execute, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { getTodayJst } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = queryOne<{
    id: string;
    entry_number: string;
    entry_type: string;
    title: string;
    planned_amount: number;
    planned_date: string;
    status: string;
    purchase_order_id: string | null;
    change_order_id: string | null;
  }>(
    `SELECT * FROM cashflow_entries WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "入出金データが見つかりません。" }, { status: 404 });
  }

  const body = await request.json();
  const nextStatus = body.status ?? existing.status;
  let actualDate = body.actual_date !== undefined ? body.actual_date : undefined;
  let actualAmount =
    body.actual_amount !== undefined ? toNullableInt(body.actual_amount) : undefined;

  if (nextStatus === "settled" && existing.status !== "settled") {
    if (!actualDate) actualDate = getTodayJst();
    if (actualAmount === undefined || actualAmount === null) {
      actualAmount = existing.planned_amount;
    }
  } else if (nextStatus !== "settled" && body.status !== undefined) {
    actualDate = null;
    actualAmount = null;
  }

  execute(
    `UPDATE cashflow_entries SET
       title = COALESCE(?, title),
       counterparty_name = COALESCE(?, counterparty_name),
       category = COALESCE(?, category),
       payment_terms = COALESCE(?, payment_terms),
       billing_date = COALESCE(?, billing_date),
       planned_date = COALESCE(?, planned_date),
       planned_amount = COALESCE(?, planned_amount),
       status = COALESCE(?, status),
       actual_date = CASE WHEN ? = 1 THEN ? ELSE actual_date END,
       actual_amount = CASE WHEN ? = 1 THEN ? ELSE actual_amount END,
       notes = COALESCE(?, notes),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.title !== undefined ? String(body.title) : null,
    body.counterparty_name !== undefined ? String(body.counterparty_name) : null,
    body.category !== undefined ? String(body.category) : null,
    body.payment_terms !== undefined ? String(body.payment_terms) : null,
    body.billing_date !== undefined ? String(body.billing_date) : null,
    body.planned_date !== undefined ? String(body.planned_date) : null,
    body.planned_amount !== undefined ? toInt(body.planned_amount) : null,
    body.status !== undefined ? String(body.status) : null,
    actualDate !== undefined ? 1 : 0,
    actualDate ?? null,
    actualAmount !== undefined ? 1 : 0,
    actualAmount ?? null,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  // Auto-sync when settling:
  // 1) If outflow linked to PO -> reflect paid_amount in linked budget item
  // 2) If inflow linked to Change Order -> advance change order to 'paid' (step 9!)
  if (nextStatus === "settled" && existing.status !== "settled") {
    const settledAmt = actualAmount ?? existing.planned_amount;
    if (existing.entry_type === "outflow" && existing.purchase_order_id) {
      const po = queryOne<{ budget_item_id: string | null }>(
        `SELECT budget_item_id FROM purchase_orders WHERE id = ?`,
        existing.purchase_order_id
      );
      if (po?.budget_item_id) {
        execute(
          `UPDATE budget_items
           SET paid_amount = paid_amount + ?,
               billed_amount = MAX(billed_amount, paid_amount + ?),
               updated_at = datetime('now')
           WHERE id = ? AND organization_id = ?`,
          settledAmt,
          settledAmt,
          po.budget_item_id,
          user.organization_id
        );
      }
    }
    if (existing.entry_type === "inflow" && existing.change_order_id) {
      execute(
        `UPDATE change_orders SET status = 'paid', updated_at = datetime('now') WHERE id = ? AND organization_id = ?`,
        existing.change_order_id,
        user.organization_id
      );
    }
  }

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "cashflow_entry",
    entityId: id,
    summary: `入出金 ${existing.entry_number}「${body.title ?? existing.title}」を更新（状態: ${nextStatus}）`,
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

  const existing = queryOne<{ id: string; entry_number: string; title: string }>(
    `SELECT id, entry_number, title FROM cashflow_entries WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "入出金データが見つかりません。" }, { status: 404 });
  }

  execute(
    `UPDATE cashflow_entries SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "DELETE",
    entityType: "cashflow_entry",
    entityId: id,
    summary: `入出金 ${existing.entry_number}「${existing.title}」をゴミ箱へ移動`,
  });

  return NextResponse.json({ ok: true });
}
