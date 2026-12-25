import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, newId, queryAll } from "@/lib/db";
import { logAudit } from "@/lib/auth";

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") ?? "";
  const tradeId = searchParams.get("tradeId") ?? "";
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const overrunOnly = searchParams.get("overrunOnly") === "true";

  const rows = queryAll<{
    id: string;
    organization_id: string;
    project_id: string;
    project_code: string;
    project_name: string;
    trade_category_id: string;
    trade_name: string;
    trade_code: string;
    item_name: string;
    contract_allocation: number;
    initial_budget: number;
    revised_budget: number;
    estimated_unordered: number;
    billed_amount: number;
    paid_amount: number;
    notes: string;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
    ordered_amount: number;
  }>(
    `SELECT b.*,
       p.project_code, p.name AS project_name,
       tc.name AS trade_name, tc.code AS trade_code,
       COALESCE((SELECT SUM(po.order_amount) FROM purchase_orders po WHERE po.budget_item_id = b.id AND po.approval_status = 'approved' AND po.deleted_at IS NULL), 0) AS ordered_amount
     FROM budget_items b
     JOIN projects p ON p.id = b.project_id AND p.deleted_at IS NULL
     JOIN trade_categories tc ON tc.id = b.trade_category_id
     WHERE b.organization_id = ? AND b.deleted_at IS NULL
     ORDER BY p.project_code ASC, tc.sort_order ASC, b.created_at ASC`,
    user.organization_id
  );

  let items = rows.map((b) => {
    const forecastCost = b.ordered_amount + b.estimated_unordered;
    const forecastProfit = b.contract_allocation - forecastCost;
    const forecastMargin =
      b.contract_allocation > 0 ? (forecastProfit / b.contract_allocation) * 100 : 0;
    const budgetOverrun = Math.max(0, forecastCost - b.revised_budget);
    return {
      ...b,
      forecast_cost: forecastCost,
      forecast_profit: forecastProfit,
      forecast_margin: forecastMargin,
      budget_overrun: budgetOverrun,
    };
  });

  if (projectId && projectId !== "all") {
    items = items.filter((b) => b.project_id === projectId);
  }
  if (tradeId && tradeId !== "all") {
    items = items.filter((b) => b.trade_category_id === tradeId);
  }
  if (q) {
    items = items.filter(
      (b) =>
        b.item_name.toLowerCase().includes(q) ||
        b.trade_name.toLowerCase().includes(q) ||
        b.project_name.toLowerCase().includes(q) ||
        b.notes.toLowerCase().includes(q)
    );
  }
  if (overrunOnly) {
    items = items.filter((b) => b.budget_overrun > 0);
  }

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    if (!body.project_id || !body.trade_category_id || !String(body.item_name ?? "").trim()) {
      return NextResponse.json(
        { error: "案件・工種・明細名称は必須です。" },
        { status: 400 }
      );
    }

    const id = newId("bdg");
    const initialBudget = toInt(body.initial_budget, 0);
    const revisedBudget =
      body.revised_budget !== undefined && body.revised_budget !== ""
        ? toInt(body.revised_budget, initialBudget)
        : initialBudget;
    const unordered =
      body.estimated_unordered !== undefined && body.estimated_unordered !== ""
        ? toInt(body.estimated_unordered, revisedBudget)
        : revisedBudget;

    execute(
      `INSERT INTO budget_items (
        id, organization_id, project_id, trade_category_id, item_name,
        contract_allocation, initial_budget, revised_budget, estimated_unordered,
        billed_amount, paid_amount, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.organization_id,
      String(body.project_id),
      String(body.trade_category_id),
      String(body.item_name).trim(),
      toInt(body.contract_allocation, 0),
      initialBudget,
      revisedBudget,
      unordered,
      toInt(body.billed_amount, 0),
      toInt(body.paid_amount, 0),
      String(body.notes ?? "")
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "budget_item",
      entityId: id,
      summary: `実行予算明細「${String(body.item_name).trim()}」（予算 ¥${revisedBudget.toLocaleString("ja-JP")}）を追加`,
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    console.error("Create budget error:", err);
    return NextResponse.json({ error: "実行予算明細の追加に失敗しました。" }, { status: 500 });
  }
}
