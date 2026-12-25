import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { queryAll } from "@/lib/db";
import { getTodayJst } from "@/lib/types";
import { computeCashflowReport } from "@/lib/cashflow-engine";

interface ProjectSummaryRow {
  id: string;
  project_code: string;
  name: string;
  client_name: string;
  construction_type: string;
  status: string;
  start_date: string;
  end_date: string;
  contract_amount: number;
  progress_rate: number;
  manager_name: string | null;
  initial_budget_total: number;
  revised_budget_total: number;
  unordered_total: number;
  billed_total: number;
  paid_total: number;
  ordered_total: number;
}

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const orgId = user.organization_id;
  const today = getTodayJst();

  const projects = queryAll<ProjectSummaryRow>(
    `SELECT
       p.id, p.project_code, p.name, p.client_name, p.construction_type,
       p.status, p.start_date, p.end_date, p.contract_amount, p.progress_rate,
       u.name AS manager_name,
       COALESCE((SELECT SUM(b.initial_budget) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS initial_budget_total,
       COALESCE((SELECT SUM(b.revised_budget) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS revised_budget_total,
       COALESCE((SELECT SUM(b.estimated_unordered) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS unordered_total,
       COALESCE((SELECT SUM(b.billed_amount) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS billed_total,
       COALESCE((SELECT SUM(b.paid_amount) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS paid_total,
       COALESCE((SELECT SUM(po.order_amount) FROM purchase_orders po WHERE po.project_id = p.id AND po.approval_status = 'approved' AND po.deleted_at IS NULL), 0) AS ordered_total
     FROM projects p
     LEFT JOIN users u ON u.id = p.manager_user_id
     WHERE p.organization_id = ? AND p.deleted_at IS NULL
     ORDER BY p.project_code ASC`,
    orgId
  ).map((p) => {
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

  // Overrun budget items for precise alerts
  const overrunItems = queryAll<{
    id: string;
    project_id: string;
    project_code: string;
    project_name: string;
    trade_name: string;
    item_name: string;
    revised_budget: number;
    estimated_unordered: number;
    ordered_amount: number;
  }>(
    `SELECT
       b.id, b.project_id, p.project_code, p.name AS project_name,
       t.name AS trade_name, b.item_name, b.revised_budget, b.estimated_unordered,
       COALESCE((SELECT SUM(po.order_amount) FROM purchase_orders po WHERE po.budget_item_id = b.id AND po.approval_status = 'approved' AND po.deleted_at IS NULL), 0) AS ordered_amount
     FROM budget_items b
     JOIN projects p ON p.id = b.project_id AND p.deleted_at IS NULL
     JOIN trade_categories t ON t.id = b.trade_category_id
     WHERE b.organization_id = ? AND b.deleted_at IS NULL`,
    orgId
  )
    .map((b) => ({
      ...b,
      forecast_cost: b.ordered_amount + b.estimated_unordered,
      overrun: b.ordered_amount + b.estimated_unordered - b.revised_budget,
    }))
    .filter((b) => b.overrun > 0);

  // Tasks
  const tasks = queryAll<{
    id: string;
    project_id: string | null;
    project_code: string | null;
    project_name: string | null;
    assignee_name: string | null;
    title: string;
    category: string;
    priority: string;
    status: string;
    due_date: string;
  }>(
    `SELECT t.id, t.project_id, p.project_code, p.name AS project_name,
            u.name AS assignee_name, t.title, t.category, t.priority, t.status, t.due_date
     FROM tasks t
     LEFT JOIN projects p ON p.id = t.project_id
     LEFT JOIN users u ON u.id = t.assignee_user_id
     WHERE t.organization_id = ? AND t.deleted_at IS NULL AND t.status != 'done'
     ORDER BY t.due_date ASC, CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC`,
    orgId
  );

  const overdueTasks = tasks.filter((t) => t.due_date && t.due_date < today);
  const todayTasks = tasks.filter((t) => t.due_date === today);
  const upcomingTasks = tasks.filter((t) => !t.due_date || t.due_date > today).slice(0, 6);

  // Uncollected RFQs & Upcoming Order Deadlines
  const rfqs = queryAll<{
    id: string;
    project_id: string;
    project_code: string;
    project_name: string;
    trade_name: string;
    vendor_name: string;
    title: string;
    work_start_date: string;
    quote_due_date: string;
    order_due_date: string;
    status: string;
    quoted_amount: number | null;
  }>(
    `SELECT r.id, r.project_id, p.project_code, p.name AS project_name,
            tc.name AS trade_name, v.company_name AS vendor_name,
            r.title, r.work_start_date, r.quote_due_date, r.order_due_date, r.status, r.quoted_amount
     FROM rfqs r
     JOIN projects p ON p.id = r.project_id AND p.deleted_at IS NULL
     JOIN trade_categories tc ON tc.id = r.trade_category_id
     JOIN vendors v ON v.id = r.vendor_id
     WHERE r.organization_id = ? AND r.deleted_at IS NULL
     ORDER BY r.order_due_date ASC`,
    orgId
  );

  const uncollectedRfqs = rfqs.filter(
    (r) => r.status === "not_requested" || r.status === "requested"
  );
  const upcomingOrdersSchedule = rfqs
    .filter((r) => r.status !== "rejected")
    .slice(0, 6);

  // Orders needing approval or missing ack
  const pendingOrders = queryAll<{
    id: string;
    order_number: string;
    project_name: string;
    vendor_name: string;
    title: string;
    order_amount: number;
    order_date: string;
  }>(
    `SELECT po.id, po.order_number, p.name AS project_name, v.company_name AS vendor_name,
            po.title, po.order_amount, po.order_date
     FROM purchase_orders po
     JOIN projects p ON p.id = po.project_id AND p.deleted_at IS NULL
     JOIN vendors v ON v.id = po.vendor_id
     WHERE po.organization_id = ? AND po.deleted_at IS NULL AND po.approval_status = 'pending'
     ORDER BY po.created_at DESC`,
    orgId
  );

  const missingAckOrders = queryAll<{
    id: string;
    order_number: string;
    project_name: string;
    vendor_name: string;
    title: string;
    order_amount: number;
    order_date: string;
  }>(
    `SELECT po.id, po.order_number, p.name AS project_name, v.company_name AS vendor_name,
            po.title, po.order_amount, po.order_date
     FROM purchase_orders po
     JOIN projects p ON p.id = po.project_id AND p.deleted_at IS NULL
     JOIN vendors v ON v.id = po.vendor_id
     WHERE po.organization_id = ? AND po.deleted_at IS NULL AND po.approval_status = 'approved' AND po.ack_received = 0
     ORDER BY po.order_date ASC`,
    orgId
  );

  // Build unified Alerts
  const alerts: {
    id: string;
    severity: "critical" | "warning" | "info";
    category: string;
    title: string;
    detail: string;
    href: string;
  }[] = [];

  for (const item of overrunItems) {
    alerts.push({
      id: `overrun_${item.id}`,
      severity: "critical",
      category: "予算超過",
      title: `${item.project_name}（${item.trade_name}）`,
      detail: `実行予算を ¥${item.overrun.toLocaleString("ja-JP")} 超過見込（変更予算 ¥${item.revised_budget.toLocaleString("ja-JP")} → 予測原価 ¥${item.forecast_cost.toLocaleString("ja-JP")}）`,
      href: `/budgets?projectId=${item.project_id}`,
    });
  }
  for (const t of overdueTasks) {
    alerts.push({
      id: `task_${t.id}`,
      severity: "critical",
      category: "期限超過タスク",
      title: t.title,
      detail: `期限 ${t.due_date}${t.project_name ? ` / ${t.project_name}` : ""}（担当: ${t.assignee_name ?? "未定"}）`,
      href: `/tasks`,
    });
  }
  for (const po of pendingOrders) {
    alerts.push({
      id: `pending_po_${po.id}`,
      severity: "warning",
      category: "発注承認待ち",
      title: `${po.order_number} ${po.title}`,
      detail: `${po.vendor_name} / 金額 ¥${po.order_amount.toLocaleString("ja-JP")}（承認で実行予算へ計上）`,
      href: `/orders`,
    });
  }
  for (const po of missingAckOrders) {
    alerts.push({
      id: `ack_${po.id}`,
      severity: "warning",
      category: "注文請書未回収",
      title: `${po.order_number} ${po.vendor_name}`,
      detail: `発注日 ${po.order_date} / ${po.project_name}`,
      href: `/orders`,
    });
  }
  for (const r of uncollectedRfqs.slice(0, 4)) {
    alerts.push({
      id: `rfq_${r.id}`,
      severity: r.quote_due_date < today ? "critical" : "info",
      category: r.status === "not_requested" ? "見積未依頼" : "見積未回収",
      title: `${r.project_name} / ${r.trade_name}（${r.vendor_name}）`,
      detail: `回答期限 ${r.quote_due_date} / 発注期限 ${r.order_due_date}`,
      href: `/rfqs`,
    });
  }

  // Phase 2: Change Orders (unapproved & work_done-unbilled alerts)
  const changeOrders = queryAll<{
    id: string;
    change_number: string;
    project_name: string;
    title: string;
    status: string;
    estimated_sales_amount: number;
    approved_sales_amount: number | null;
  }>(
    `SELECT co.id, co.change_number, p.name AS project_name, co.title, co.status,
            co.estimated_sales_amount, co.approved_sales_amount
     FROM change_orders co
     JOIN projects p ON p.id = co.project_id AND p.deleted_at IS NULL
     WHERE co.organization_id = ? AND co.deleted_at IS NULL`,
    orgId
  );

  const unapprovedChangeOrders = changeOrders.filter((c) =>
    ["occurred", "reviewing", "rfq_sent", "quoted"].includes(c.status)
  );
  const unbilledDoneChangeOrders = changeOrders.filter((c) => c.status === "work_done");

  for (const co of unbilledDoneChangeOrders) {
    alerts.push({
      id: `co_unbilled_${co.id}`,
      severity: "critical",
      category: "追加工事未請求",
      title: `${co.change_number} ${co.title}`,
      detail: `${co.project_name} / 施工完了済（¥${(co.approved_sales_amount ?? co.estimated_sales_amount).toLocaleString("ja-JP")}）— 請求漏れ防止のため請求計上してください`,
      href: `/change-orders`,
    });
  }
  for (const co of unapprovedChangeOrders.slice(0, 3)) {
    alerts.push({
      id: `co_unapproved_${co.id}`,
      severity: "warning",
      category: "未承認追加工事",
      title: `${co.change_number} ${co.title}`,
      detail: `${co.project_name} / 見込売上 ¥${co.estimated_sales_amount.toLocaleString("ja-JP")}`,
      href: `/change-orders`,
    });
  }

  // Phase 2: Live 12-month Cashflow projection
  const cfReport = computeCashflowReport(orgId, "2026-12", 12);
  if (cfReport.summary.shortfallMonths.length > 0) {
    alerts.unshift({
      id: "cf_shortfall",
      severity: "critical",
      category: "資金ショート予測",
      title: `${cfReport.summary.shortfallMonths.join(", ")} に残高不足の見込`,
      detail: `最低予測残高 ¥${cfReport.summary.minForecastBalance.toLocaleString("ja-JP")}（安全ライン ¥${cfReport.summary.safetyThreshold.toLocaleString("ja-JP")}）`,
      href: `/cashflow`,
    });
  } else if (cfReport.summary.warningMonths.length > 0) {
    alerts.unshift({
      id: "cf_warning",
      severity: "warning",
      category: "資金安全ライン割れ",
      title: `${cfReport.summary.warningMonths.join(", ")} に安全下限を下回る見込`,
      detail: `最低予測残高 ¥${cfReport.summary.minForecastBalance.toLocaleString("ja-JP")}（安全ライン ¥${cfReport.summary.safetyThreshold.toLocaleString("ja-JP")}）`,
      href: `/cashflow`,
    });
  }

  // Company-wide KPIs
  const activeProjects = projects.filter((p) => p.status !== "lost");
  const totalContract = activeProjects.reduce((s, p) => s + p.contract_amount, 0);
  const totalForecastCost = activeProjects.reduce((s, p) => s + p.forecast_cost, 0);
  const totalForecastProfit = totalContract - totalForecastCost;
  const avgMargin = totalContract > 0 ? (totalForecastProfit / totalContract) * 100 : 0;
  const totalOrdered = activeProjects.reduce((s, p) => s + p.ordered_total, 0);
  const totalUnordered = activeProjects.reduce((s, p) => s + p.unordered_total, 0);

  const monthlyOutlook = cfReport.monthly.slice(0, 6).map((m) => ({
    month: m.month,
    revenue: m.inflow_effective,
    outflow: m.outflow_effective + m.fixed_cost,
    balance: m.closing_balance,
    is_below_safety: m.is_below_safety,
    is_shortfall: m.is_shortfall,
  }));

  return NextResponse.json({
    today,
    kpis: {
      activeProjectsCount: activeProjects.filter(
        (p) => p.status === "in_progress" || p.status === "contracted"
      ).length,
      totalProjectsCount: activeProjects.length,
      totalContract,
      totalForecastCost,
      totalForecastProfit,
      avgMargin,
      totalOrdered,
      totalUnordered,
      overdueTasksCount: overdueTasks.length,
      todayTasksCount: todayTasks.length,
      uncollectedRfqsCount: uncollectedRfqs.length,
      pendingOrdersCount: pendingOrders.length,
      missingAckCount: missingAckOrders.length,
      overrunCount: overrunItems.length,
      unapprovedChangeOrdersCount: unapprovedChangeOrders.length,
      unbilledChangeOrdersCount: unbilledDoneChangeOrders.length,
      currentBankBalance: cfReport.summary.currentBalance,
      minForecastBalance: cfReport.summary.minForecastBalance,
      shortfallMonthsCount: cfReport.summary.shortfallMonths.length,
      warningMonthsCount: cfReport.summary.warningMonths.length,
    },
    projects,
    overdueTasks,
    todayTasks,
    upcomingTasks,
    upcomingOrdersSchedule,
    pendingOrders,
    alerts,
    monthlyOutlook,
  });
}
