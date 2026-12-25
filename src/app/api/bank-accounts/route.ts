import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";

export async function PATCH(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await request.json();
  const bank = queryOne<{ id: string }>(
    `SELECT id FROM bank_accounts WHERE organization_id = ? LIMIT 1`,
    user.organization_id
  );
  if (!bank) {
    return NextResponse.json({ error: "銀行口座が見つかりません。" }, { status: 404 });
  }

  execute(
    `UPDATE bank_accounts SET
       bank_name = COALESCE(?, bank_name),
       branch_name = COALESCE(?, branch_name),
       current_balance = COALESCE(?, current_balance),
       safety_threshold = COALESCE(?, safety_threshold),
       as_of_date = COALESCE(?, as_of_date),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.bank_name !== undefined ? String(body.bank_name) : null,
    body.branch_name !== undefined ? String(body.branch_name) : null,
    body.current_balance !== undefined ? toInt(body.current_balance) : null,
    body.safety_threshold !== undefined ? toInt(body.safety_threshold) : null,
    body.as_of_date !== undefined ? String(body.as_of_date) : null,
    bank.id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "bank_account",
    entityId: bank.id,
    summary: `銀行残高・資金安全ラインを更新（現在残高 ¥${toInt(body.current_balance).toLocaleString("ja-JP")}）`,
  });

  return NextResponse.json({ ok: true });
}
