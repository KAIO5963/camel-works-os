import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, newId, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { getTodayJst } from "@/lib/types";

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") ?? "";
  const approval = searchParams.get("approval") ?? "";
  const ack = searchParams.get("ack") ?? "";
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  let orders = queryAll<{
    id: string;
    organization_id: string;
    order_number: string;
    project_id: string;
    project_code: string;
    project_name: string;
    project_address: string;
    budget_item_id: string | null;
    trade_category_id: string;
    trade_name: string;
    vendor_id: string;
    vendor_name: string;
    vendor_contact: string;
    vendor_phone: string;
    vendor_email: string;
    vendor_invoice_number: string;
    rfq_id: string | null;
    title: string;
    order_amount: number;
    order_date: string;
    delivery_date: string;
    payment_terms: string;
    approval_status: string;
    approved_by_user_id: string | null;
    approved_by_name: string | null;
    approved_at: string | null;
    ack_received: number;
    ack_received_date: string | null;
    work_status: string;
    notes: string;
    created_at: string;
    updated_at: string;
  }>(
    `SELECT po.*,
       p.project_code, p.name AS project_name, p.address AS project_address,
       tc.name AS trade_name,
       v.company_name AS vendor_name, v.contact_name AS vendor_contact,
       v.phone AS vendor_phone, v.email AS vendor_email, v.invoice_number AS vendor_invoice_number,
       u.name AS approved_by_name
     FROM purchase_orders po
     JOIN projects p ON p.id = po.project_id AND p.deleted_at IS NULL
     JOIN trade_categories tc ON tc.id = po.trade_category_id
     JOIN vendors v ON v.id = po.vendor_id
     LEFT JOIN users u ON u.id = po.approved_by_user_id
     WHERE po.organization_id = ? AND po.deleted_at IS NULL
     ORDER BY CASE po.approval_status WHEN 'pending' THEN 1 WHEN 'draft' THEN 2 WHEN 'approved' THEN 3 ELSE 4 END, po.order_number DESC`,
    user.organization_id
  );

  if (projectId && projectId !== "all") {
    orders = orders.filter((o) => o.project_id === projectId);
  }
  if (approval && approval !== "all") {
    orders = orders.filter((o) => o.approval_status === approval);
  }
  if (ack === "missing") {
    orders = orders.filter((o) => o.approval_status === "approved" && o.ack_received === 0);
  }
  if (q) {
    orders = orders.filter(
      (o) =>
        o.order_number.toLowerCase().includes(q) ||
        o.title.toLowerCase().includes(q) ||
        o.project_name.toLowerCase().includes(q) ||
        o.vendor_name.toLowerCase().includes(q) ||
        o.trade_name.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ orders });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const projectId = String(body.project_id ?? "");
    const tradeId = String(body.trade_category_id ?? "");
    const vendorId = String(body.vendor_id ?? "");
    const title = String(body.title ?? "").trim();
    const orderAmount = toInt(body.order_amount, 0);

    if (!projectId || !tradeId || !vendorId || !title || orderAmount <= 0) {
      return NextResponse.json(
        { error: "案件・工種・協力業者・件名・発注金額（1円以上）は必須です。" },
        { status: 400 }
      );
    }

    const year = new Date().getFullYear();
    const prefix = `PO-${year}-`;
    const latest = queryOne<{ order_number: string }>(
      `SELECT order_number FROM purchase_orders WHERE order_number LIKE ? ORDER BY order_number DESC LIMIT 1`,
      `${prefix}%`
    );
    const nextSeq = latest
      ? Number(latest.order_number.replace(prefix, "")) + 1
      : 1;
    const orderNumber = `${prefix}${String(nextSeq).padStart(4, "0")}`;

    let budgetItemId: string | null = body.budget_item_id || null;
    if (!budgetItemId) {
      const matchedBudget = queryOne<{ id: string }>(
        `SELECT id FROM budget_items WHERE project_id = ? AND trade_category_id = ? AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`,
        projectId,
        tradeId
      );
      budgetItemId = matchedBudget?.id ?? null;
    }

    const vendor = queryOne<{ payment_terms: string }>(
      `SELECT payment_terms FROM vendors WHERE id = ?`,
      vendorId
    );

    const id = newId("po");
    const status = body.submit_for_approval ? "pending" : "draft";

    execute(
      `INSERT INTO purchase_orders (
        id, organization_id, order_number, project_id, budget_item_id, trade_category_id,
        vendor_id, rfq_id, title, order_amount, order_date, delivery_date, payment_terms,
        approval_status, work_status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ordered', ?)`,
      id,
      user.organization_id,
      orderNumber,
      projectId,
      budgetItemId,
      tradeId,
      vendorId,
      body.rfq_id || null,
      title,
      orderAmount,
      String(body.order_date || getTodayJst()),
      String(body.delivery_date ?? ""),
      String(body.payment_terms || vendor?.payment_terms || "月末締め翌月末払い"),
      status,
      String(body.notes ?? "")
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "purchase_order",
      entityId: id,
      summary: `発注書 ${orderNumber}「${title}」（¥${orderAmount.toLocaleString("ja-JP")}）を${status === "pending" ? "作成・承認申請" : "下書き保存"}`,
    });

    return NextResponse.json({ id, order_number: orderNumber }, { status: 201 });
  } catch (err) {
    console.error("Create PO error:", err);
    return NextResponse.json({ error: "発注書の登録に失敗しました。" }, { status: 500 });
  }
}
