import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const project = queryOne<Record<string, unknown>>(
    `SELECT p.*, u.name AS manager_name
     FROM projects p
     LEFT JOIN users u ON u.id = p.manager_user_id
     WHERE p.id = ? AND p.organization_id = ? AND p.deleted_at IS NULL`,
    id,
    user.organization_id
  );

  if (!project) {
    return NextResponse.json({ error: "案件が見つかりません。" }, { status: 404 });
  }

  const budgets = queryAll<{
    id: string;
    trade_category_id: string;
    trade_name: string;
    item_name: string;
    contract_allocation: number;
    initial_budget: number;
    revised_budget: number;
    estimated_unordered: number;
    billed_amount: number;
    paid_amount: number;
    ordered_amount: number;
    notes: string;
  }>(
    `SELECT b.*, tc.name AS trade_name, tc.code AS trade_code,
       COALESCE((SELECT SUM(po.order_amount) FROM purchase_orders po WHERE po.budget_item_id = b.id AND po.approval_status = 'approved' AND po.deleted_at IS NULL), 0) AS ordered_amount
     FROM budget_items b
     JOIN trade_categories tc ON tc.id = b.trade_category_id
     WHERE b.project_id = ? AND b.organization_id = ? AND b.deleted_at IS NULL
     ORDER BY tc.sort_order ASC, b.created_at ASC`,
    id,
    user.organization_id
  ).map((b) => {
    const forecastCost = b.ordered_amount + b.estimated_unordered;
    return {
      ...b,
      forecast_cost: forecastCost,
      budget_overrun: Math.max(0, forecastCost - b.revised_budget),
    };
  });

  const rfqs = queryAll<Record<string, unknown>>(
    `SELECT r.*, tc.name AS trade_name, v.company_name AS vendor_name
     FROM rfqs r
     JOIN trade_categories tc ON tc.id = r.trade_category_id
     JOIN vendors v ON v.id = r.vendor_id
     WHERE r.project_id = ? AND r.organization_id = ? AND r.deleted_at IS NULL
     ORDER BY r.work_start_date ASC`,
    id,
    user.organization_id
  );

  const orders = queryAll<Record<string, unknown>>(
    `SELECT po.*, tc.name AS trade_name, v.company_name AS vendor_name
     FROM purchase_orders po
     JOIN trade_categories tc ON tc.id = po.trade_category_id
     JOIN vendors v ON v.id = po.vendor_id
     WHERE po.project_id = ? AND po.organization_id = ? AND po.deleted_at IS NULL
     ORDER BY po.order_date DESC`,
    id,
    user.organization_id
  );

  const tasks = queryAll<Record<string, unknown>>(
    `SELECT t.*, u.name AS assignee_name
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_user_id
     WHERE t.project_id = ? AND t.organization_id = ? AND t.deleted_at IS NULL
     ORDER BY CASE t.status WHEN 'done' THEN 2 ELSE 1 END, t.due_date ASC`,
    id,
    user.organization_id
  );

  return NextResponse.json({ project, budgets, rfqs, orders, tasks });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = queryOne<{ id: string; project_code: string; name: string }>(
    `SELECT id, project_code, name FROM projects WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "案件が見つかりません。" }, { status: 404 });
  }

  const body = await request.json();
  execute(
    `UPDATE projects SET
       name = COALESCE(?, name),
       address = COALESCE(?, address),
       client_name = COALESCE(?, client_name),
       client_contact = COALESCE(?, client_contact),
       designer_name = COALESCE(?, designer_name),
       construction_type = COALESCE(?, construction_type),
       status = COALESCE(?, status),
       start_date = COALESCE(?, start_date),
       end_date = COALESCE(?, end_date),
       contract_amount = COALESCE(?, contract_amount),
       manager_user_id = COALESCE(?, manager_user_id),
       progress_rate = COALESCE(?, progress_rate),
       notes = COALESCE(?, notes),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.name !== undefined ? String(body.name) : null,
    body.address !== undefined ? String(body.address) : null,
    body.client_name !== undefined ? String(body.client_name) : null,
    body.client_contact !== undefined ? String(body.client_contact) : null,
    body.designer_name !== undefined ? String(body.designer_name) : null,
    body.construction_type !== undefined ? String(body.construction_type) : null,
    body.status !== undefined ? String(body.status) : null,
    body.start_date !== undefined ? String(body.start_date) : null,
    body.end_date !== undefined ? String(body.end_date) : null,
    body.contract_amount !== undefined ? toInt(body.contract_amount) : null,
    body.manager_user_id !== undefined ? body.manager_user_id : null,
    body.progress_rate !== undefined ? Math.max(0, Math.min(100, toInt(body.progress_rate))) : null,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "project",
    entityId: id,
    summary: `案件「${existing.project_code} ${body.name ?? existing.name}」を更新`,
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

  const existing = queryOne<{ id: string; project_code: string; name: string }>(
    `SELECT id, project_code, name FROM projects WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "案件が見つかりません。" }, { status: 404 });
  }

  execute(
    `UPDATE projects SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "DELETE",
    entityType: "project",
    entityId: id,
    summary: `案件「${existing.project_code} ${existing.name}」をゴミ箱へ移動（復元可能）`,
  });

  return NextResponse.json({ ok: true });
}
