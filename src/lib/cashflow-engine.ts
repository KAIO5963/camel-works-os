import { queryAll, queryOne } from "./db";
import type { BankAccount, CashflowEntry, CashflowMonthlyRow, FixedCost } from "./types";

function getMonthRange(startYm: string, count: number): string[] {
  const [yStr, mStr] = startYm.split("-");
  const startY = Number(yStr) || 2026;
  const startM = (Number(mStr) || 12) - 1;
  const months: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(startY, startM + i, 1));
    months.push(d.toISOString().slice(0, 7));
  }
  return months;
}

export function computeCashflowReport(orgId: string, startYm = "2026-12", monthsCount = 12) {
  const bank = queryOne<BankAccount>(
    `SELECT * FROM bank_accounts WHERE organization_id = ? LIMIT 1`,
    orgId
  ) ?? {
    id: "bnk_default",
    organization_id: orgId,
    bank_name: "メイン口座",
    branch_name: "",
    account_type: "普通",
    current_balance: 0,
    safety_threshold: 10000000,
    as_of_date: "2026-12-22",
    updated_at: "",
  };

  const fixedCosts = queryAll<FixedCost>(
    `SELECT * FROM fixed_costs WHERE organization_id = ? ORDER BY pay_day ASC, id ASC`,
    orgId
  );
  const monthlyFixedTotal = fixedCosts
    .filter((f) => f.active === 1)
    .reduce((s, f) => s + f.monthly_amount, 0);

  const entries = queryAll<CashflowEntry>(
    `SELECT c.*,
       p.project_code, p.name AS project_name, p.client_name AS project_client,
       v.company_name AS vendor_name, v.invoice_number AS vendor_invoice_number,
       po.order_number
     FROM cashflow_entries c
     LEFT JOIN projects p ON p.id = c.project_id
     LEFT JOIN vendors v ON v.id = c.vendor_id
     LEFT JOIN purchase_orders po ON po.id = c.purchase_order_id
     WHERE c.organization_id = ? AND c.deleted_at IS NULL
     ORDER BY COALESCE(c.actual_date, c.planned_date) ASC, c.entry_number ASC`,
    orgId
  );

  const months = getMonthRange(startYm, monthsCount);
  let runningBalance = bank.current_balance;
  const asOfDate = bank.as_of_date || "2026-12-22";

  const monthly: CashflowMonthlyRow[] = months.map((ym) => {
    const opening = runningBalance;
    let inflowPlanned = 0;
    let inflowActual = 0;
    let inflowEffective = 0;
    let outflowPlanned = 0;
    let outflowActual = 0;
    let outflowEffective = 0;

    for (const e of entries) {
      const effectiveDate = e.status === "settled" && e.actual_date ? e.actual_date : e.planned_date;
      if (!effectiveDate || effectiveDate.slice(0, 7) !== ym) continue;

      const amt = e.status === "settled" && e.actual_amount !== null ? e.actual_amount : e.planned_amount;
      // Entries already settled on/before bank.as_of_date are already reflected in bank.current_balance
      const alreadyInBank = e.status === "settled" && effectiveDate <= asOfDate;

      if (e.entry_type === "inflow") {
        inflowPlanned += e.planned_amount;
        if (e.status === "settled") inflowActual += e.actual_amount ?? e.planned_amount;
        if (!alreadyInBank) inflowEffective += amt;
      } else {
        outflowPlanned += e.planned_amount;
        if (e.status === "settled") outflowActual += e.actual_amount ?? e.planned_amount;
        if (!alreadyInBank) outflowEffective += amt;
      }
    }

    const net = inflowEffective - outflowEffective - monthlyFixedTotal;
    const closing = opening + net;
    runningBalance = closing;

    return {
      month: ym,
      opening_balance: opening,
      inflow_planned: inflowPlanned,
      inflow_actual: inflowActual,
      inflow_effective: inflowEffective,
      outflow_planned: outflowPlanned,
      outflow_actual: outflowActual,
      outflow_effective: outflowEffective,
      fixed_cost: monthlyFixedTotal,
      net_cashflow: net,
      closing_balance: closing,
      is_shortfall: closing < 0,
      is_below_safety: closing < bank.safety_threshold,
    };
  });

  // Per-project cash summary
  const projectMap = new Map<
    string,
    {
      project_id: string;
      project_code: string;
      project_name: string;
      inflow_total: number;
      inflow_settled: number;
      outflow_total: number;
      outflow_settled: number;
      net_cash: number;
    }
  >();

  for (const e of entries) {
    if (!e.project_id) continue;
    const existing = projectMap.get(e.project_id) ?? {
      project_id: e.project_id,
      project_code: e.project_code ?? "",
      project_name: e.project_name ?? "",
      inflow_total: 0,
      inflow_settled: 0,
      outflow_total: 0,
      outflow_settled: 0,
      net_cash: 0,
    };
    const amt = e.status === "settled" && e.actual_amount !== null ? e.actual_amount : e.planned_amount;
    if (e.entry_type === "inflow") {
      existing.inflow_total += amt;
      if (e.status === "settled") existing.inflow_settled += amt;
    } else {
      existing.outflow_total += amt;
      if (e.status === "settled") existing.outflow_settled += amt;
    }
    existing.net_cash = existing.inflow_total - existing.outflow_total;
    projectMap.set(e.project_id, existing);
  }

  const projectSummary = Array.from(projectMap.values()).sort((a, b) =>
    a.project_code.localeCompare(b.project_code)
  );

  const minBalance = monthly.reduce(
    (min, m) => (m.closing_balance < min ? m.closing_balance : min),
    bank.current_balance
  );
  const shortfallMonths = monthly.filter((m) => m.is_shortfall).map((m) => m.month);
  const warningMonths = monthly.filter((m) => m.is_below_safety).map((m) => m.month);

  return {
    bank,
    fixedCosts,
    monthlyFixedTotal,
    entries,
    monthly,
    projectSummary,
    summary: {
      currentBalance: bank.current_balance,
      safetyThreshold: bank.safety_threshold,
      minForecastBalance: minBalance,
      endOf12MonthsBalance: monthly[monthly.length - 1]?.closing_balance ?? bank.current_balance,
      shortfallMonths,
      warningMonths,
      unpaidOutflowCount: entries.filter((e) => e.entry_type === "outflow" && e.status !== "settled").length,
      unpaidOutflowTotal: entries
        .filter((e) => e.entry_type === "outflow" && e.status !== "settled")
        .reduce((s, e) => s + e.planned_amount, 0),
      uncollectedInflowCount: entries.filter((e) => e.entry_type === "inflow" && e.status !== "settled").length,
      uncollectedInflowTotal: entries
        .filter((e) => e.entry_type === "inflow" && e.status !== "settled")
        .reduce((s, e) => s + e.planned_amount, 0),
    },
  };
}
