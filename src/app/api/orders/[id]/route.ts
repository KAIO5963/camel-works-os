import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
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
    order_number: string;
    title: string;
    order_amount: number;
    approval_status: string;
    budget_item_id: string | null;
    project_id: string;
    trade_category_id: string;
  }>(
    `SELECT * FROM purchase_orders WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "発注書が見つかりません。" }, { status: 404 });
  }

  const body = await request.json();

  // Human Approval Gate: only admin can approve or reject orders
  if (body.action === "approve") {
    if (user.role !== "admin") {
      return NextResponse.json(
        { error: "発注の最終承認は代表取締役（管理者）権限が必要です。" },
        { status: 403 }
      );
    }
    if (existing.approval_status === "approved") {
      return NextResponse.json({ ok: true });
    }

    // Ensure linked budget item exists
    let budgetItemId = existing.budget_item_id;
    if (!budgetItemId) {
      const matched = queryOne<{ id: string }>(
        `SELECT id FROM budget_items WHERE project_id = ? AND trade_category_id = ? AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`,
        existing.project_id,
        existing.trade_category_id
      );
      budgetItemId = matched?.id ?? null;
    }

    execute(
      `UPDATE purchase_orders SET
         approval_status = 'approved',
         approved_by_user_id = ?,
         approved_at = datetime('now'),
         budget_item_id = ?,
         updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`,
      user.id,
      budgetItemId,
      id,
      user.organization_id
    );

    // Automatically deduct newly approved order amount from estimated_unordered on linked budget item (floor at 0)
    if (budgetItemId) {
      execute(
        `UPDATE budget_items
         SET estimated_unordered = MAX(0, estimated_unordered - ?),
             updated_at = datetime('now')
         WHERE id = ? AND organization_id = ?`,
        existing.order_amount,
        budgetItemId,
        user.organization_id
      );
    }

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "APPROVE",
      entityType: "purchase_order",
      entityId: id,
      summary: `発注書 ${existing.order_number}「${existing.title}」（¥${existing.order_amount.toLocaleString("ja-JP")}）を承認し実行予算へ自動連動`,
    });

    return NextResponse.json({ ok: true });
  }

  if (body.action === "reject") {
    if (user.role !== "admin") {
      return NextResponse.json(
        { error: "差戻しは代表取締役（管理者）権限が必要です。" },
        { status: 403 }
      );
    }
    execute(
      `UPDATE purchase_orders SET
         approval_status = 'rejected',
         notes = CASE WHEN ? != '' THEN notes || ' / 差戻し理由: ' || ? ELSE notes END,
         updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`,
      String(body.reason ?? ""),
      String(body.reason ?? ""),
      id,
      user.organization_id
    );
    logAudit({
      organizationId: user.organization_id,
      user,
      action: "REJECT",
      entityType: "purchase_order",
      entityId: id,
      summary: `発注書 ${existing.order_number} を差戻し${body.reason ? `（理由: ${body.reason}）` : ""}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "submit") {
    execute(
      `UPDATE purchase_orders SET approval_status = 'pending', updated_at = datetime('now') WHERE id = ? AND organization_id = ?`,
      id,
      user.organization_id
    );
    logAudit({
      organizationId: user.organization_id,
      user,
      action: "UPDATE",
      entityType: "purchase_order",
      entityId: id,
      summary: `発注書 ${existing.order_number} を承認申請`,
    });
    return NextResponse.json({ ok: true });
  }

  const nextAck =
    body.ack_received !== undefined ? (body.ack_received ? 1 : 0) : null;
  const ackDate =
    nextAck === 1 ? String(body.ack_received_date || getTodayJst()) : nextAck === 0 ? null : undefined;

  execute(
    `UPDATE purchase_orders SET
       title = COALESCE(?, title),
       order_amount = COALESCE(?, order_amount),
       order_date = COALESCE(?, order_date),
       delivery_date = COALESCE(?, delivery_date),
       payment_terms = COALESCE(?, payment_terms),
       ack_received = COALESCE(?, ack_received),
       ack_received_date = CASE WHEN ? = 1 THEN ? ELSE ack_received_date END,
       work_status = COALESCE(?, work_status),
       notes = COALESCE(?, notes),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.title !== undefined ? String(body.title) : null,
    body.order_amount !== undefined ? toInt(body.order_amount) : null,
    body.order_date !== undefined ? String(body.order_date) : null,
    body.delivery_date !== undefined ? String(body.delivery_date) : null,
    body.payment_terms !== undefined ? String(body.payment_terms) : null,
    nextAck,
    ackDate !== undefined ? 1 : 0,
    ackDate ?? null,
    body.work_status !== undefined ? String(body.work_status) : null,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "purchase_order",
    entityId: id,
    summary: `発注書 ${existing.order_number} を更新${nextAck === 1 ? "（注文請書回収済に更新）" : ""}`,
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

  const existing = queryOne<{ id: string; order_number: string; title: string }>(
    `SELECT id, order_number, title FROM purchase_orders WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "発注書が見つかりません。" }, { status: 404 });
  }

  execute(
    `UPDATE purchase_orders SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "DELETE",
    entityType: "purchase_order",
    entityId: id,
    summary: `発注書 ${existing.order_number}「${existing.title}」をゴミ箱へ移動`,
  });

  return NextResponse.json({ ok: true });
}
