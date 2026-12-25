import { NextResponse } from "next/server";
import { requireAuth, toNullableInt } from "@/lib/api-helpers";
import { execute, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { subtractDays } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = queryOne<{
    id: string;
    title: string;
    trade_category_id: string;
    work_start_date: string;
  }>(
    `SELECT id, title, trade_category_id, work_start_date FROM rfqs WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "見積依頼が見つかりません。" }, { status: 404 });
  }

  const body = await request.json();
  const nextWorkStart = body.work_start_date ?? existing.work_start_date;
  let recalc: {
    rfqDue: string;
    quoteDue: string;
    decisionDue: string;
    orderDue: string;
    preMeeting: string;
    finalCheck: string;
  } | null = null;

  if (body.work_start_date && body.work_start_date !== existing.work_start_date) {
    const trade = queryOne<{
      rfq_days_before: number;
      quote_due_days_before: number;
      decision_days_before: number;
      order_due_days_before: number;
      pre_meeting_days_before: number;
      final_check_days_before: number;
    }>(`SELECT * FROM trade_categories WHERE id = ?`, existing.trade_category_id);

    recalc = {
      rfqDue: subtractDays(nextWorkStart, trade?.rfq_days_before ?? 45),
      quoteDue: subtractDays(nextWorkStart, trade?.quote_due_days_before ?? 30),
      decisionDue: subtractDays(nextWorkStart, trade?.decision_days_before ?? 25),
      orderDue: subtractDays(nextWorkStart, trade?.order_due_days_before ?? 21),
      preMeeting: subtractDays(nextWorkStart, trade?.pre_meeting_days_before ?? 7),
      finalCheck: subtractDays(nextWorkStart, trade?.final_check_days_before ?? 1),
    };
  }

  const hasQuotedAmount = body.quoted_amount !== undefined;
  const quotedVal = hasQuotedAmount ? toNullableInt(body.quoted_amount) : undefined;
  const autoStatus =
    body.status !== undefined
      ? String(body.status)
      : quotedVal !== undefined && quotedVal !== null
      ? "quoted"
      : null;

  execute(
    `UPDATE rfqs SET
       title = COALESCE(?, title),
       work_start_date = COALESCE(?, work_start_date),
       rfq_due_date = COALESCE(?, rfq_due_date),
       quote_due_date = COALESCE(?, quote_due_date),
       decision_due_date = COALESCE(?, decision_due_date),
       order_due_date = COALESCE(?, order_due_date),
       pre_meeting_date = COALESCE(?, pre_meeting_date),
       final_check_date = COALESCE(?, final_check_date),
       quoted_amount = CASE WHEN ? = 1 THEN ? ELSE quoted_amount END,
       status = COALESCE(?, status),
       notes = COALESCE(?, notes),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.title !== undefined ? String(body.title) : null,
    body.work_start_date !== undefined ? String(body.work_start_date) : null,
    recalc ? recalc.rfqDue : null,
    recalc ? recalc.quoteDue : null,
    recalc ? recalc.decisionDue : null,
    recalc ? recalc.orderDue : null,
    recalc ? recalc.preMeeting : null,
    recalc ? recalc.finalCheck : null,
    hasQuotedAmount ? 1 : 0,
    quotedVal ?? null,
    autoStatus,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "rfq",
    entityId: id,
    summary: `見積依頼「${body.title ?? existing.title}」を更新`,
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

  const existing = queryOne<{ id: string; title: string }>(
    `SELECT id, title FROM rfqs WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "見積依頼が見つかりません。" }, { status: 404 });
  }

  execute(
    `UPDATE rfqs SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "DELETE",
    entityType: "rfq",
    entityId: id,
    summary: `見積依頼「${existing.title}」をゴミ箱へ移動`,
  });

  return NextResponse.json({ ok: true });
}
