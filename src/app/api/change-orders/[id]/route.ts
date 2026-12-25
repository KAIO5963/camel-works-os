import { NextResponse } from "next/server";
import { requireAuth, toInt, toNullableInt } from "@/lib/api-helpers";
import { execute, newId, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { calcPaymentDueDate, getTodayJst } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = queryOne<{
    id: string;
    change_number: string;
    project_id: string;
    trade_category_id: string | null;
    title: string;
    status: string;
    estimated_sales_amount: number;
    approved_sales_amount: number | null;
    estimated_cost_amount: number;
    budget_synced: number;
    invoice_synced: number;
  }>(
    `SELECT * FROM change_orders WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "追加変更工事が見つかりません。" }, { status: 404 });
  }

  const body = await request.json();

  // Action 1: Reflect client approval to Project Contract Amount & Revised Budget
  if (body.action === "sync_to_budget") {
    if (existing.budget_synced === 1) {
      return NextResponse.json({ ok: true, alreadySynced: true });
    }
    const salesAmt =
      toNullableInt(body.approved_sales_amount) ??
      existing.approved_sales_amount ??
      existing.estimated_sales_amount;
    const costAmt = toInt(body.estimated_cost_amount, existing.estimated_cost_amount);
    const today = getTodayJst();

    // Update project contract_amount
    execute(
      `UPDATE projects SET contract_amount = contract_amount + ?, updated_at = datetime('now') WHERE id = ? AND organization_id = ?`,
      salesAmt,
      existing.project_id,
      user.organization_id
    );

    // Add a dedicated budget line item for this approved change order
    execute(
      `INSERT INTO budget_items (
        id, organization_id, project_id, trade_category_id, item_name,
        contract_allocation, initial_budget, revised_budget, estimated_unordered,
        billed_amount, paid_amount, notes
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 0, 0, ?)`,
      newId("bdg"),
      user.organization_id,
      existing.project_id,
      existing.trade_category_id || "tr_08",
      `【追加変更 ${existing.change_number}】${existing.title}`,
      salesAmt,
      costAmt,
      costAmt,
      `施主承認(${today})により追加変更工事から自動連動`
    );

    execute(
      `UPDATE change_orders SET
         status = CASE WHEN status IN ('occurred','reviewing','rfq_sent','quoted') THEN 'client_approved' ELSE status END,
         approved_sales_amount = ?,
         approved_date = COALESCE(approved_date, ?),
         budget_synced = 1,
         updated_at = datetime('now')
       WHERE id = ? AND organization_id = ?`,
      salesAmt,
      today,
      id,
      user.organization_id
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "APPROVE",
      entityType: "change_order",
      entityId: id,
      summary: `追加変更工事 ${existing.change_number} を施主承認確定（請負額 +¥${salesAmt.toLocaleString("ja-JP")} / 変更実行予算 +¥${costAmt.toLocaleString("ja-JP")} へ自動連動）`,
    });

    return NextResponse.json({ ok: true });
  }

  // Action 2: Generate Client Invoice in Cashflow Entries & advance to 'invoiced' (step 8)
  if (body.action === "sync_to_invoice") {
    if (existing.invoice_synced === 1) {
      return NextResponse.json({ ok: true, alreadySynced: true });
    }
    const salesAmt = existing.approved_sales_amount ?? existing.estimated_sales_amount;
    if (salesAmt <= 0) {
      return NextResponse.json({ error: "請求金額（承認売上額）が0円のため請求書を作成できません。" }, { status: 400 });
    }
    const project = queryOne<{ client_name: string; name: string }>(
      `SELECT client_name, name FROM projects WHERE id = ?`,
      existing.project_id
    );

    const year = new Date().getFullYear();
    const prefix = `INV-${year}-`;
    const latest = queryOne<{ entry_number: string }>(
      `SELECT entry_number FROM cashflow_entries WHERE entry_number LIKE ? ORDER BY entry_number DESC LIMIT 1`,
      `${prefix}%`
    );
    const seq = latest ? Number(latest.entry_number.replace(prefix, "")) + 1 : 1;
    const entryNumber = `${prefix}${String(seq).padStart(4, "0")}`;
    const today = getTodayJst();
    const dueDate = calcPaymentDueDate(today, "月末締め翌月末払い");

    const cfId = newId("cf");
    execute(
      `INSERT INTO cashflow_entries (
        id, organization_id, entry_number, entry_type, project_id, change_order_id,
        counterparty_name, title, category, payment_terms,
        billing_date, planned_date, planned_amount, status, notes
      ) VALUES (?, ?, ?, 'inflow', ?, ?, ?, ?, '追加変更工事代金', '月末締め翌月末払い', ?, ?, ?, 'billed', ?)`,
      cfId,
      user.organization_id,
      entryNumber,
      existing.project_id,
      id,
      project?.client_name ?? "",
      `【追加変更 ${existing.change_number}】${existing.title}`,
      today,
      dueDate,
      salesAmt,
      `追加変更工事 ${existing.change_number} から自動請求計上`
    );

    execute(
      `UPDATE change_orders SET status = 'invoiced', invoice_synced = 1, updated_at = datetime('now') WHERE id = ? AND organization_id = ?`,
      id,
      user.organization_id
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "cashflow_entry",
      entityId: cfId,
      summary: `追加変更工事 ${existing.change_number} から請求書 ${entryNumber}（¥${salesAmt.toLocaleString("ja-JP")}）を自動生成し資金繰りへ連動`,
    });

    return NextResponse.json({ ok: true, entry_number: entryNumber, cashflow_id: cfId });
  }

  // Standard field & status update
  const nextStatus = body.status ?? existing.status;
  const approvedDate =
    nextStatus === "client_approved" && !body.approved_date
      ? getTodayJst()
      : body.approved_date ?? null;

  execute(
    `UPDATE change_orders SET
       title = COALESCE(?, title),
       trade_category_id = COALESCE(?, trade_category_id),
       vendor_id = COALESCE(?, vendor_id),
       reason = COALESCE(?, reason),
       source_channel = COALESCE(?, source_channel),
       status = COALESCE(?, status),
       estimated_sales_amount = COALESCE(?, estimated_sales_amount),
       approved_sales_amount = CASE WHEN ? = 1 THEN ? ELSE approved_sales_amount END,
       estimated_cost_amount = COALESCE(?, estimated_cost_amount),
       approved_date = COALESCE(?, approved_date),
       notes = COALESCE(?, notes),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.title !== undefined ? String(body.title) : null,
    body.trade_category_id !== undefined ? body.trade_category_id : null,
    body.vendor_id !== undefined ? body.vendor_id : null,
    body.reason !== undefined ? String(body.reason) : null,
    body.source_channel !== undefined ? String(body.source_channel) : null,
    body.status !== undefined ? String(body.status) : null,
    body.estimated_sales_amount !== undefined ? toInt(body.estimated_sales_amount) : null,
    body.approved_sales_amount !== undefined ? 1 : 0,
    body.approved_sales_amount !== undefined ? toNullableInt(body.approved_sales_amount) : null,
    body.estimated_cost_amount !== undefined ? toInt(body.estimated_cost_amount) : null,
    approvedDate,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "change_order",
    entityId: id,
    summary: `追加変更工事 ${existing.change_number} を更新（状態: ${nextStatus}）`,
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

  const existing = queryOne<{ id: string; change_number: string; title: string }>(
    `SELECT id, change_number, title FROM change_orders WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "追加変更工事が見つかりません。" }, { status: 404 });
  }

  execute(
    `UPDATE change_orders SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "DELETE",
    entityType: "change_order",
    entityId: id,
    summary: `追加変更工事 ${existing.change_number}「${existing.title}」をゴミ箱へ移動`,
  });

  return NextResponse.json({ ok: true });
}
