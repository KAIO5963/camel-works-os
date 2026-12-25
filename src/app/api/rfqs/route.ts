import { NextResponse } from "next/server";
import { requireAuth, toNullableInt } from "@/lib/api-helpers";
import { execute, newId, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { subtractDays } from "@/lib/types";

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") ?? "";
  const status = searchParams.get("status") ?? "";
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  let rfqs = queryAll<{
    id: string;
    organization_id: string;
    project_id: string;
    project_code: string;
    project_name: string;
    trade_category_id: string;
    trade_name: string;
    vendor_id: string;
    vendor_name: string;
    vendor_email: string;
    vendor_contact: string;
    vendor_payment_terms: string;
    title: string;
    work_start_date: string;
    rfq_due_date: string;
    quote_due_date: string;
    decision_due_date: string;
    order_due_date: string;
    pre_meeting_date: string;
    final_check_date: string;
    quoted_amount: number | null;
    status: string;
    notes: string;
    created_at: string;
    updated_at: string;
    budget_target: number;
    linked_order_id: string | null;
  }>(
    `SELECT r.*,
       p.project_code, p.name AS project_name,
       tc.name AS trade_name,
       v.company_name AS vendor_name, v.email AS vendor_email,
       v.contact_name AS vendor_contact, v.payment_terms AS vendor_payment_terms,
       COALESCE((SELECT SUM(b.revised_budget) FROM budget_items b WHERE b.project_id = r.project_id AND b.trade_category_id = r.trade_category_id AND b.deleted_at IS NULL), 0) AS budget_target,
       (SELECT po.id FROM purchase_orders po WHERE po.rfq_id = r.id AND po.deleted_at IS NULL LIMIT 1) AS linked_order_id
     FROM rfqs r
     JOIN projects p ON p.id = r.project_id AND p.deleted_at IS NULL
     JOIN trade_categories tc ON tc.id = r.trade_category_id
     JOIN vendors v ON v.id = r.vendor_id
     WHERE r.organization_id = ? AND r.deleted_at IS NULL
     ORDER BY r.order_due_date ASC, r.created_at DESC`,
    user.organization_id
  );

  if (projectId && projectId !== "all") {
    rfqs = rfqs.filter((r) => r.project_id === projectId);
  }
  if (status && status !== "all") {
    rfqs = rfqs.filter((r) => r.status === status);
  }
  if (q) {
    rfqs = rfqs.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.project_name.toLowerCase().includes(q) ||
        r.vendor_name.toLowerCase().includes(q) ||
        r.trade_name.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ rfqs });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const projectId = String(body.project_id ?? "");
    const tradeId = String(body.trade_category_id ?? "");
    const vendorIds: string[] = Array.isArray(body.vendor_ids)
      ? body.vendor_ids
      : body.vendor_id
      ? [String(body.vendor_id)]
      : [];
    const title = String(body.title ?? "").trim();
    const workStartDate = String(body.work_start_date ?? "");

    if (!projectId || !tradeId || vendorIds.length === 0 || !title || !workStartDate) {
      return NextResponse.json(
        { error: "案件・工種・協力業者・件名・施工開始日は必須です。" },
        { status: 400 }
      );
    }

    const trade = queryOne<{
      name: string;
      rfq_days_before: number;
      quote_due_days_before: number;
      decision_days_before: number;
      order_due_days_before: number;
      pre_meeting_days_before: number;
      final_check_days_before: number;
    }>(`SELECT * FROM trade_categories WHERE id = ?`, tradeId);

    const rfqDue = subtractDays(workStartDate, trade?.rfq_days_before ?? 45);
    const quoteDue = subtractDays(workStartDate, trade?.quote_due_days_before ?? 30);
    const decisionDue = subtractDays(workStartDate, trade?.decision_days_before ?? 25);
    const orderDue = subtractDays(workStartDate, trade?.order_due_days_before ?? 21);
    const preMeeting = subtractDays(workStartDate, trade?.pre_meeting_days_before ?? 7);
    const finalCheck = subtractDays(workStartDate, trade?.final_check_days_before ?? 1);

    const createdIds: string[] = [];
    for (const vendorId of vendorIds) {
      const id = newId("rfq");
      execute(
        `INSERT INTO rfqs (
          id, organization_id, project_id, trade_category_id, vendor_id, title,
          work_start_date, rfq_due_date, quote_due_date, decision_due_date,
          order_due_date, pre_meeting_date, final_check_date,
          quoted_amount, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        user.organization_id,
        projectId,
        tradeId,
        vendorId,
        title,
        workStartDate,
        rfqDue,
        quoteDue,
        decisionDue,
        orderDue,
        preMeeting,
        finalCheck,
        toNullableInt(body.quoted_amount),
        String(body.status ?? "requested"),
        String(body.notes ?? "")
      );
      createdIds.push(id);
    }

    // Automatically generate reverse-calculated order-deadline task if requested
    if (body.create_task !== false) {
      execute(
        `INSERT INTO tasks (
          id, organization_id, project_id, assignee_user_id, title,
          category, priority, status, due_date, source_type, source_id, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId("tsk"),
        user.organization_id,
        projectId,
        user.id,
        `【自動逆算】${title} の業者決定・発注完了（施工開始 ${workStartDate}）`,
        "見積依頼",
        "high",
        "todo",
        orderDue,
        "rfq",
        createdIds[0],
        `回答期限: ${quoteDue} / 業者決定: ${decisionDue} / 発注期限: ${orderDue}`
      );
    }

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "rfq",
      entityId: createdIds[0],
      summary: `見積依頼「${title}」（${vendorIds.length}社・施工開始 ${workStartDate} → 発注期限 ${orderDue} 自動逆算）を作成`,
    });

    return NextResponse.json(
      { ids: createdIds, schedule: { rfqDue, quoteDue, decisionDue, orderDue, preMeeting, finalCheck } },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create RFQ error:", err);
    return NextResponse.json({ error: "見積依頼の登録に失敗しました。" }, { status: 500 });
  }
}
