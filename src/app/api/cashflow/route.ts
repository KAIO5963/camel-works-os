import { NextResponse } from "next/server";
import { requireAuth, toInt, toNullableInt } from "@/lib/api-helpers";
import { execute, newId, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { computeCashflowReport } from "@/lib/cashflow-engine";
import { calcPaymentDueDate, getTodayJst } from "@/lib/types";

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const startYm = searchParams.get("startYm") || "2026-12";
  const monthsCount = Math.min(24, Math.max(6, toInt(searchParams.get("months"), 12)));

  const report = computeCashflowReport(user.organization_id, startYm, monthsCount);

  // Approved purchase orders that don't yet have a payment cashflow entry
  const unscheduledOrders = queryAll<{
    id: string;
    order_number: string;
    project_id: string;
    project_code: string;
    project_name: string;
    vendor_id: string;
    vendor_name: string;
    title: string;
    order_amount: number;
    order_date: string;
    delivery_date: string;
    payment_terms: string;
  }>(
    `SELECT po.id, po.order_number, po.project_id, p.project_code, p.name AS project_name,
            po.vendor_id, v.company_name AS vendor_name, po.title, po.order_amount,
            po.order_date, po.delivery_date, po.payment_terms
     FROM purchase_orders po
     JOIN projects p ON p.id = po.project_id AND p.deleted_at IS NULL
     JOIN vendors v ON v.id = po.vendor_id
     WHERE po.organization_id = ? AND po.approval_status = 'approved' AND po.deleted_at IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM cashflow_entries c
         WHERE c.purchase_order_id = po.id AND c.deleted_at IS NULL
       )
     ORDER BY po.order_date ASC`,
    user.organization_id
  );

  return NextResponse.json({
    ...report,
    unscheduledOrders,
  });
}

function nextEntryNumber(prefix: string): string {
  const latest = queryOne<{ entry_number: string }>(
    `SELECT entry_number FROM cashflow_entries WHERE entry_number LIKE ? ORDER BY entry_number DESC LIMIT 1`,
    `${prefix}%`
  );
  const seq = latest ? Number(latest.entry_number.replace(prefix, "")) + 1 : 1;
  return `${prefix}${String(seq).padStart(4, "0")}`;
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();

    // Special Action: Auto-generate payment schedules from all unscheduled approved POs
    if (body.action === "sync_from_orders") {
      const orders = queryAll<{
        id: string;
        order_number: string;
        project_id: string;
        vendor_id: string;
        vendor_name: string;
        title: string;
        order_amount: number;
        order_date: string;
        delivery_date: string;
        payment_terms: string;
      }>(
        `SELECT po.id, po.order_number, po.project_id, po.vendor_id,
                v.company_name AS vendor_name, po.title, po.order_amount,
                po.order_date, po.delivery_date, po.payment_terms
         FROM purchase_orders po
         JOIN vendors v ON v.id = po.vendor_id
         WHERE po.organization_id = ? AND po.approval_status = 'approved' AND po.deleted_at IS NULL
           AND NOT EXISTS (
             SELECT 1 FROM cashflow_entries c
             WHERE c.purchase_order_id = po.id AND c.deleted_at IS NULL
           )`,
        user.organization_id
      );

      const year = new Date().getFullYear();
      let created = 0;
      for (const po of orders) {
        const baseDate = po.delivery_date || po.order_date || getTodayJst();
        const dueDate = calcPaymentDueDate(baseDate, po.payment_terms);
        const entryNum = nextEntryNumber(`PAY-${year}-`);
        execute(
          `INSERT INTO cashflow_entries (
            id, organization_id, entry_number, entry_type, project_id, vendor_id,
            purchase_order_id, counterparty_name, title, category, payment_terms,
            billing_date, planned_date, planned_amount, status, notes
          ) VALUES (?, ?, ?, 'outflow', ?, ?, ?, ?, ?, '外注工事費', ?, ?, ?, ?, 'planned', ?)`,
          newId("cf"),
          user.organization_id,
          entryNum,
          po.project_id,
          po.vendor_id,
          po.id,
          po.vendor_name,
          `${po.title}（${po.order_number}）`,
          po.payment_terms,
          baseDate,
          dueDate,
          po.order_amount,
          `承認済発注 ${po.order_number} から支払条件（${po.payment_terms}）で自動生成`
        );
        created++;
      }

      if (created > 0) {
        logAudit({
          organizationId: user.organization_id,
          user,
          action: "CREATE",
          entityType: "cashflow_entry",
          entityId: "bulk_po_sync",
          summary: `承認済発注書から未登録の支払予定 ${created} 件を自動生成`,
        });
      }

      return NextResponse.json({ created }, { status: 201 });
    }

    const entryType = body.entry_type === "outflow" ? "outflow" : "inflow";
    const title = String(body.title ?? "").trim();
    const plannedAmount = toInt(body.planned_amount, 0);
    if (!title || plannedAmount <= 0) {
      return NextResponse.json(
        { error: "件名と予定金額（1円以上）を入力してください。" },
        { status: 400 }
      );
    }

    const year = new Date().getFullYear();
    const entryNumber = nextEntryNumber(
      entryType === "inflow" ? `INV-${year}-` : `PAY-${year}-`
    );

    const paymentTerms = String(body.payment_terms || "月末締め翌月末払い");
    const billingDate = String(body.billing_date || getTodayJst());
    const plannedDate =
      String(body.planned_date || "") || calcPaymentDueDate(billingDate, paymentTerms);

    let counterparty = String(body.counterparty_name ?? "").trim();
    if (!counterparty && body.vendor_id) {
      const v = queryOne<{ company_name: string }>(
        `SELECT company_name FROM vendors WHERE id = ?`,
        body.vendor_id
      );
      counterparty = v?.company_name ?? "";
    }
    if (!counterparty && body.project_id) {
      const p = queryOne<{ client_name: string }>(
        `SELECT client_name FROM projects WHERE id = ?`,
        body.project_id
      );
      counterparty = p?.client_name ?? "";
    }

    const id = newId("cf");
    const status = String(body.status || "planned");
    const actualDate =
      status === "settled" ? String(body.actual_date || plannedDate) : null;
    const actualAmount =
      status === "settled" ? toNullableInt(body.actual_amount) ?? plannedAmount : null;

    execute(
      `INSERT INTO cashflow_entries (
        id, organization_id, entry_number, entry_type, project_id, vendor_id,
        purchase_order_id, change_order_id, counterparty_name, title, category,
        payment_terms, billing_date, planned_date, actual_date,
        planned_amount, actual_amount, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.organization_id,
      entryNumber,
      entryType,
      body.project_id || null,
      body.vendor_id || null,
      body.purchase_order_id || null,
      body.change_order_id || null,
      counterparty,
      title,
      String(body.category || (entryType === "inflow" ? "請負代金" : "外注工事費")),
      paymentTerms,
      billingDate,
      plannedDate,
      actualDate,
      plannedAmount,
      actualAmount,
      status,
      String(body.notes ?? "")
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "cashflow_entry",
      entityId: id,
      summary: `${entryType === "inflow" ? "請求・入金予定" : "支払予定"} ${entryNumber}「${title}」（¥${plannedAmount.toLocaleString("ja-JP")}）を登録`,
    });

    return NextResponse.json({ id, entry_number: entryNumber }, { status: 201 });
  } catch (err) {
    console.error("Create cashflow entry error:", err);
    return NextResponse.json({ error: "入出金データの登録に失敗しました。" }, { status: 500 });
  }
}
