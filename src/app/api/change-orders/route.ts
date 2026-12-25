import { NextResponse } from "next/server";
import { requireAuth, toInt, toNullableInt } from "@/lib/api-helpers";
import { execute, newId, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { getTodayJst } from "@/lib/types";

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") ?? "";
  const status = searchParams.get("status") ?? "";
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  let items = queryAll<{
    id: string;
    organization_id: string;
    change_number: string;
    project_id: string;
    project_code: string;
    project_name: string;
    project_client: string;
    trade_category_id: string | null;
    trade_name: string | null;
    vendor_id: string | null;
    vendor_name: string | null;
    title: string;
    reason: string;
    source_channel: string;
    status: string;
    estimated_sales_amount: number;
    approved_sales_amount: number | null;
    estimated_cost_amount: number;
    occurred_date: string;
    approved_date: string | null;
    budget_synced: number;
    invoice_synced: number;
    notes: string;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
  }>(
    `SELECT co.*,
       p.project_code, p.name AS project_name, p.client_name AS project_client,
       tc.name AS trade_name,
       v.company_name AS vendor_name
     FROM change_orders co
     JOIN projects p ON p.id = co.project_id AND p.deleted_at IS NULL
     LEFT JOIN trade_categories tc ON tc.id = co.trade_category_id
     LEFT JOIN vendors v ON v.id = co.vendor_id
     WHERE co.organization_id = ? AND co.deleted_at IS NULL
     ORDER BY co.occurred_date DESC, co.change_number DESC`,
    user.organization_id
  );

  if (projectId && projectId !== "all") {
    items = items.filter((i) => i.project_id === projectId);
  }
  if (status && status !== "all") {
    items = items.filter((i) => i.status === status);
  }
  if (q) {
    items = items.filter(
      (i) =>
        i.change_number.toLowerCase().includes(q) ||
        i.title.toLowerCase().includes(q) ||
        i.project_name.toLowerCase().includes(q) ||
        (i.vendor_name ?? "").toLowerCase().includes(q) ||
        i.reason.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const projectId = String(body.project_id ?? "");
    const title = String(body.title ?? "").trim();
    if (!projectId || !title) {
      return NextResponse.json(
        { error: "対象現場と追加変更工事の件名は必須です。" },
        { status: 400 }
      );
    }

    const year = new Date().getFullYear();
    const prefix = `CO-${year}-`;
    const latest = queryOne<{ change_number: string }>(
      `SELECT change_number FROM change_orders WHERE change_number LIKE ? ORDER BY change_number DESC LIMIT 1`,
      `${prefix}%`
    );
    const seq = latest ? Number(latest.change_number.replace(prefix, "")) + 1 : 1;
    const changeNumber = `${prefix}${String(seq).padStart(3, "0")}`;

    const id = newId("co");
    execute(
      `INSERT INTO change_orders (
        id, organization_id, change_number, project_id, trade_category_id, vendor_id,
        title, reason, source_channel, status,
        estimated_sales_amount, approved_sales_amount, estimated_cost_amount,
        occurred_date, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.organization_id,
      changeNumber,
      projectId,
      body.trade_category_id || null,
      body.vendor_id || null,
      title,
      String(body.reason ?? ""),
      String(body.source_channel || "現場打合せ"),
      String(body.status || "occurred"),
      toInt(body.estimated_sales_amount, 0),
      toNullableInt(body.approved_sales_amount),
      toInt(body.estimated_cost_amount, 0),
      String(body.occurred_date || getTodayJst()),
      String(body.notes ?? "")
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "change_order",
      entityId: id,
      summary: `追加変更工事 ${changeNumber}「${title}」（見込売上 ¥${toInt(body.estimated_sales_amount, 0).toLocaleString("ja-JP")}）を登録`,
    });

    return NextResponse.json({ id, change_number: changeNumber }, { status: 201 });
  } catch (err) {
    console.error("Create change order error:", err);
    return NextResponse.json({ error: "追加変更工事の登録に失敗しました。" }, { status: 500 });
  }
}
