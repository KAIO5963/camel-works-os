import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, queryAll } from "@/lib/db";
import { logAudit } from "@/lib/auth";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const trades = queryAll(
    `SELECT * FROM trade_categories WHERE organization_id = ? ORDER BY sort_order ASC`,
    user.organization_id
  );
  return NextResponse.json({ trades });
}

export async function PATCH(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await request.json();
  const id = String(body.id ?? "");
  if (!id) {
    return NextResponse.json({ error: "工種IDが必要です。" }, { status: 400 });
  }

  execute(
    `UPDATE trade_categories SET
       rfq_days_before = COALESCE(?, rfq_days_before),
       quote_due_days_before = COALESCE(?, quote_due_days_before),
       decision_days_before = COALESCE(?, decision_days_before),
       order_due_days_before = COALESCE(?, order_due_days_before),
       pre_meeting_days_before = COALESCE(?, pre_meeting_days_before),
       final_check_days_before = COALESCE(?, final_check_days_before)
     WHERE id = ? AND organization_id = ?`,
    body.rfq_days_before !== undefined ? toInt(body.rfq_days_before, 45) : null,
    body.quote_due_days_before !== undefined ? toInt(body.quote_due_days_before, 30) : null,
    body.decision_days_before !== undefined ? toInt(body.decision_days_before, 25) : null,
    body.order_due_days_before !== undefined ? toInt(body.order_due_days_before, 21) : null,
    body.pre_meeting_days_before !== undefined ? toInt(body.pre_meeting_days_before, 7) : null,
    body.final_check_days_before !== undefined ? toInt(body.final_check_days_before, 1) : null,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "trade_category",
    entityId: id,
    summary: `工種マスタ（${body.name ?? id}）の自動逆算日数を更新`,
    diff: body,
  });

  return NextResponse.json({ ok: true });
}
