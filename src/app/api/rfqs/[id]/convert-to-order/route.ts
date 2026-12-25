import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { execute, newId, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { getTodayJst } from "@/lib/types";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const rfq = queryOne<{
    id: string;
    project_id: string;
    trade_category_id: string;
    vendor_id: string;
    title: string;
    work_start_date: string;
    quoted_amount: number | null;
    vendor_name: string;
    payment_terms: string;
  }>(
    `SELECT r.*, v.company_name AS vendor_name, v.payment_terms
     FROM rfqs r
     JOIN vendors v ON v.id = r.vendor_id
     WHERE r.id = ? AND r.organization_id = ? AND r.deleted_at IS NULL`,
    id,
    user.organization_id
  );

  if (!rfq) {
    return NextResponse.json({ error: "見積依頼が見つかりません。" }, { status: 404 });
  }
  if (!rfq.quoted_amount || rfq.quoted_amount <= 0) {
    return NextResponse.json(
      { error: "見積回答金額を入力してから発注書を作成してください。" },
      { status: 400 }
    );
  }

  // Mark selected on this RFQ and rejected on competing RFQs for same project+trade
  execute(
    `UPDATE rfqs SET status = 'selected', updated_at = datetime('now') WHERE id = ?`,
    rfq.id
  );
  execute(
    `UPDATE rfqs SET status = 'rejected', updated_at = datetime('now')
     WHERE project_id = ? AND trade_category_id = ? AND id != ? AND status IN ('quoted','requested') AND deleted_at IS NULL`,
    rfq.project_id,
    rfq.trade_category_id,
    rfq.id
  );

  // Match corresponding budget item automatically
  const budgetItem = queryOne<{ id: string }>(
    `SELECT id FROM budget_items WHERE project_id = ? AND trade_category_id = ? AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`,
    rfq.project_id,
    rfq.trade_category_id
  );

  // Generate next PO number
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

  const orderId = newId("po");
  const today = getTodayJst();

  execute(
    `INSERT INTO purchase_orders (
      id, organization_id, order_number, project_id, budget_item_id, trade_category_id,
      vendor_id, rfq_id, title, order_amount, order_date, delivery_date, payment_terms,
      approval_status, work_status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'ordered', ?)`,
    orderId,
    user.organization_id,
    orderNumber,
    rfq.project_id,
    budgetItem?.id ?? null,
    rfq.trade_category_id,
    rfq.vendor_id,
    rfq.id,
    rfq.title,
    rfq.quoted_amount,
    today,
    rfq.work_start_date,
    rfq.payment_terms || "月末締め翌月末払い",
    `相見積採用（${rfq.vendor_name}）から自動転記。管理者の承認待ち。`
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "CREATE",
    entityType: "purchase_order",
    entityId: orderId,
    summary: `見積採用（${rfq.vendor_name} ¥${rfq.quoted_amount.toLocaleString("ja-JP")}）から発注書 ${orderNumber} を自動生成し承認申請`,
  });

  return NextResponse.json({ order_id: orderId, order_number: orderNumber }, { status: 201 });
}
