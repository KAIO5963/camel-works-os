import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, newId, queryAll } from "@/lib/db";
import { logAudit } from "@/lib/auth";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const items = queryAll(
    `SELECT * FROM fixed_costs WHERE organization_id = ? ORDER BY pay_day ASC, id ASC`,
    user.organization_id
  );
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await request.json();
  const name = String(body.name ?? "").trim();
  const monthlyAmount = toInt(body.monthly_amount, 0);
  if (!name || monthlyAmount <= 0) {
    return NextResponse.json({ error: "固定費名と月額を入力してください。" }, { status: 400 });
  }

  const id = newId("fix");
  execute(
    `INSERT INTO fixed_costs (id, organization_id, name, category, monthly_amount, pay_day, active, notes)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    id,
    user.organization_id,
    name,
    String(body.category || "管理費"),
    monthlyAmount,
    Math.max(1, Math.min(31, toInt(body.pay_day, 25))),
    String(body.notes ?? "")
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "CREATE",
    entityType: "fixed_cost",
    entityId: id,
    summary: `月次固定費「${name}」（月額 ¥${monthlyAmount.toLocaleString("ja-JP")}）を登録`,
  });

  return NextResponse.json({ id }, { status: 201 });
}
