import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, newId, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { getTodayJst } from "@/lib/types";

const TEMPLATE_PRESETS: Record<
  string,
  { tradeId: string; itemName: string; ratio: number }[]
> = {
  steel_store: [
    { tradeId: "tr_01", itemName: "外部足場・仮囲い・仮設電気水道", ratio: 0.04 },
    { tradeId: "tr_03", itemName: "基礎・土間コンクリート一式", ratio: 0.14 },
    { tradeId: "tr_04", itemName: "S造鉄骨製作・建方一式", ratio: 0.24 },
    { tradeId: "tr_05", itemName: "屋根・外壁パネル一式", ratio: 0.13 },
    { tradeId: "tr_08", itemName: "店舗内装仕上（LGS・PB・床・塗装）", ratio: 0.12 },
    { tradeId: "tr_11", itemName: "電気設備・照明一式", ratio: 0.09 },
    { tradeId: "tr_12", itemName: "給排水衛生・空調換気設備一式", ratio: 0.07 },
    { tradeId: "tr_14", itemName: "外構・駐車場舗装・サイン", ratio: 0.04 },
  ],
  interior_renovation: [
    { tradeId: "tr_01", itemName: "養生・既存解体・産廃処分", ratio: 0.08 },
    { tradeId: "tr_06", itemName: "建具・フロントサッシ・造作什器", ratio: 0.16 },
    { tradeId: "tr_08", itemName: "内装仕上（LGS・PB・クロス・床）", ratio: 0.28 },
    { tradeId: "tr_09", itemName: "塗装・左官仕上一式", ratio: 0.08 },
    { tradeId: "tr_11", itemName: "店舗電気・照明設備一式", ratio: 0.14 },
    { tradeId: "tr_12", itemName: "給排水・空調換気改修一式", ratio: 0.11 },
  ],
};

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const status = searchParams.get("status") ?? "";
  const sort = searchParams.get("sort") ?? "code_desc";

  const rows = queryAll<{
    id: string;
    organization_id: string;
    project_code: string;
    name: string;
    address: string;
    client_name: string;
    client_contact: string;
    designer_name: string;
    construction_type: string;
    status: string;
    start_date: string;
    end_date: string;
    contract_amount: number;
    manager_user_id: string | null;
    manager_name: string | null;
    progress_rate: number;
    notes: string;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
    initial_budget_total: number;
    revised_budget_total: number;
    unordered_total: number;
    billed_total: number;
    paid_total: number;
    ordered_total: number;
    open_tasks_count: number;
  }>(
    `SELECT p.*, u.name AS manager_name,
       COALESCE((SELECT SUM(b.initial_budget) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS initial_budget_total,
       COALESCE((SELECT SUM(b.revised_budget) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS revised_budget_total,
       COALESCE((SELECT SUM(b.estimated_unordered) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS unordered_total,
       COALESCE((SELECT SUM(b.billed_amount) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS billed_total,
       COALESCE((SELECT SUM(b.paid_amount) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS paid_total,
       COALESCE((SELECT SUM(po.order_amount) FROM purchase_orders po WHERE po.project_id = p.id AND po.approval_status = 'approved' AND po.deleted_at IS NULL), 0) AS ordered_total,
       COALESCE((SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status != 'done' AND t.deleted_at IS NULL), 0) AS open_tasks_count
     FROM projects p
     LEFT JOIN users u ON u.id = p.manager_user_id
     WHERE p.organization_id = ? AND p.deleted_at IS NULL`,
    user.organization_id
  );

  let projects = rows.map((p) => {
    const forecastCost = p.ordered_total + p.unordered_total;
    const forecastProfit = p.contract_amount - forecastCost;
    const forecastMargin =
      p.contract_amount > 0 ? (forecastProfit / p.contract_amount) * 100 : 0;
    const budgetOverrun = Math.max(0, forecastCost - p.revised_budget_total);
    return {
      ...p,
      forecast_cost: forecastCost,
      forecast_profit: forecastProfit,
      forecast_margin: forecastMargin,
      budget_overrun: budgetOverrun,
    };
  });

  if (q) {
    projects = projects.filter(
      (p) =>
        p.project_code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.client_name.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q) ||
        (p.manager_name ?? "").toLowerCase().includes(q)
    );
  }
  if (status && status !== "all") {
    projects = projects.filter((p) => p.status === status);
  }

  projects.sort((a, b) => {
    switch (sort) {
      case "amount_desc":
        return b.contract_amount - a.contract_amount;
      case "margin_asc":
        return a.forecast_margin - b.forecast_margin;
      case "end_asc":
        return (a.end_date || "9999").localeCompare(b.end_date || "9999");
      case "code_asc":
        return a.project_code.localeCompare(b.project_code);
      default:
        return b.project_code.localeCompare(a.project_code);
    }
  });

  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const name = String(body.name ?? "").trim();
    if (!name) {
      return NextResponse.json({ error: "工事名称を入力してください。" }, { status: 400 });
    }

    const year = new Date().getFullYear();
    const prefix = `CW-${year}-`;
    const latest = queryOne<{ project_code: string }>(
      `SELECT project_code FROM projects WHERE project_code LIKE ? ORDER BY project_code DESC LIMIT 1`,
      `${prefix}%`
    );
    const nextSeq = latest
      ? Number(latest.project_code.replace(prefix, "")) + 1
      : 1;
    const projectCode = `${prefix}${String(nextSeq).padStart(3, "0")}`;

    const id = newId("prj");
    const contractAmount = toInt(body.contract_amount, 0);
    const managerId = body.manager_user_id || user.id;
    const startDate = String(body.start_date ?? "");
    const endDate = String(body.end_date ?? "");

    execute(
      `INSERT INTO projects (
        id, organization_id, project_code, name, address, client_name, client_contact,
        designer_name, construction_type, status, start_date, end_date,
        contract_amount, manager_user_id, progress_rate, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.organization_id,
      projectCode,
      name,
      String(body.address ?? ""),
      String(body.client_name ?? ""),
      String(body.client_contact ?? ""),
      String(body.designer_name ?? ""),
      String(body.construction_type ?? "S造店舗新築"),
      String(body.status ?? "contracted"),
      startDate,
      endDate,
      contractAmount,
      managerId,
      toInt(body.progress_rate, 0),
      String(body.notes ?? "")
    );

    // One-input-links-all: auto-generate budget framework & kick-off tasks from template
    const templateKey = String(body.template ?? "none");
    const preset = TEMPLATE_PRESETS[templateKey];
    let createdBudgetCount = 0;
    if (preset && preset.length > 0) {
      const targetCostRate = 0.8; // 粗利20%目標で初期実行予算枠を自動算出
      for (const item of preset) {
        const allocation = Math.round(contractAmount * item.ratio);
        const budget = Math.round(allocation * targetCostRate);
        execute(
          `INSERT INTO budget_items (
            id, organization_id, project_id, trade_category_id, item_name,
            contract_allocation, initial_budget, revised_budget, estimated_unordered,
            billed_amount, paid_amount, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`,
          newId("bdg"),
          user.organization_id,
          id,
          item.tradeId,
          item.itemName,
          allocation,
          budget,
          budget,
          budget,
          "案件登録テンプレートから自動生成"
        );
        createdBudgetCount++;
      }

      const today = getTodayJst();
      execute(
        `INSERT INTO tasks (
          id, organization_id, project_id, assignee_user_id, title,
          category, priority, status, due_date, source_type, source_id, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId("tsk"),
        user.organization_id,
        id,
        managerId,
        `【立ち上げ】${name} 実行予算精査・先行工種の見積依頼作成`,
        "見積依頼",
        "high",
        "todo",
        today,
        "project",
        id,
        "案件登録時に自動生成された初期タスク"
      );
    }

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "project",
      entityId: id,
      summary: `案件「${projectCode} ${name}」を登録${createdBudgetCount > 0 ? `（テンプレート連動で予算${createdBudgetCount}工種＆初期タスク自動生成）` : ""}`,
      diff: { projectCode, contractAmount, templateKey },
    });

    return NextResponse.json(
      { id, project_code: projectCode, created_budget_count: createdBudgetCount },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create project error:", err);
    return NextResponse.json({ error: "案件の登録に失敗しました。" }, { status: 500 });
  }
}
