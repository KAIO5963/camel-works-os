import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, newId, queryAll } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { analyzeQuoteText } from "@/lib/ai-parsers";
import type { UnitPriceRecord } from "@/lib/types";

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") ?? "cost_forecast";

  // Mode 1: Cross-workspace full search across projects, meetings, vendors, quotes, change orders, docs, unit prices
  if (mode === "search") {
    const q = (searchParams.get("q") ?? "").trim();
    if (!q) return NextResponse.json({ results: [] });
    const like = `%${q}%`;
    const orgId = user.organization_id;

    const results: { type: string; title: string; subtitle: string; snippet: string; href: string }[] = [];

    for (const r of queryAll<{ id: string; project_code: string; name: string; notes: string }>(
      `SELECT id, project_code, name, notes FROM projects WHERE organization_id = ? AND deleted_at IS NULL AND (name LIKE ? OR notes LIKE ? OR client_name LIKE ?) LIMIT 8`,
      orgId, like, like, like
    )) {
      results.push({ type: "案件", title: `${r.project_code} ${r.name}`, subtitle: "案件・現場", snippet: r.notes, href: `/projects/${r.id}` });
    }

    for (const r of queryAll<{ id: string; title: string; meeting_date: string; summary: string; raw_transcript: string }>(
      `SELECT id, title, meeting_date, summary, raw_transcript FROM meeting_notes WHERE organization_id = ? AND deleted_at IS NULL AND (title LIKE ? OR summary LIKE ? OR raw_transcript LIKE ?) LIMIT 8`,
      orgId, like, like, like
    )) {
      results.push({ type: "AI議事録", title: r.title, subtitle: r.meeting_date, snippet: r.summary, href: `/ai-hub` });
    }

    for (const r of queryAll<{ id: string; change_number: string; title: string; reason: string }>(
      `SELECT id, change_number, title, reason FROM change_orders WHERE organization_id = ? AND deleted_at IS NULL AND (title LIKE ? OR reason LIKE ?) LIMIT 8`,
      orgId, like, like
    )) {
      results.push({ type: "追加変更工事", title: `${r.change_number} ${r.title}`, subtitle: "追加変更", snippet: r.reason, href: `/change-orders` });
    }

    for (const r of queryAll<{ id: string; company_name: string; trades_json: string; notes: string }>(
      `SELECT id, company_name, trades_json, notes FROM vendors WHERE organization_id = ? AND deleted_at IS NULL AND (company_name LIKE ? OR trades_json LIKE ? OR notes LIKE ?) LIMIT 8`,
      orgId, like, like, like
    )) {
      results.push({ type: "協力業者", title: r.company_name, subtitle: "業者マスタ", snippet: r.notes, href: `/vendors` });
    }

    for (const r of queryAll<{ id: string; item_name: string; unit: string; unit_price: number; vendor_name: string; recorded_month: string }>(
      `SELECT id, item_name, unit, unit_price, vendor_name, recorded_month FROM unit_price_history WHERE organization_id = ? AND (item_name LIKE ? OR vendor_name LIKE ?) LIMIT 8`,
      orgId, like, like
    )) {
      results.push({
        type: "過去単価DB",
        title: `${r.item_name}（¥${r.unit_price.toLocaleString("ja-JP")} / ${r.unit}）`,
        subtitle: `${r.vendor_name} / ${r.recorded_month}`,
        snippet: "過去実績単価マスタ",
        href: `/ai-hub`,
      });
    }

    for (const r of queryAll<{ id: string; doc_number: string; title: string; notes: string }>(
      `SELECT id, doc_number, title, notes FROM field_documents WHERE organization_id = ? AND deleted_at IS NULL AND (title LIKE ? OR content_json LIKE ? OR notes LIKE ?) LIMIT 8`,
      orgId, like, like, like
    )) {
      results.push({ type: "現場帳票", title: `${r.doc_number} ${r.title}`, subtitle: "日報・質疑・安全書類", snippet: r.notes, href: `/documents` });
    }

    return NextResponse.json({ results });
  }

  // Mode 2: Unit price list + EAC Cost Forecast per project
  const unitPrices = queryAll<UnitPriceRecord>(
    `SELECT u.*, tc.name AS trade_name
     FROM unit_price_history u
     JOIN trade_categories tc ON tc.id = u.trade_category_id
     WHERE u.organization_id = ?
     ORDER BY tc.sort_order ASC, u.recorded_month DESC`,
    user.organization_id
  );

  const forecasts = queryAll<{
    id: string;
    project_code: string;
    name: string;
    contract_amount: number;
    progress_rate: number;
    revised_budget: number;
    ordered_total: number;
    unordered_total: number;
    paid_total: number;
    co_pending_cost: number;
  }>(
    `SELECT p.id, p.project_code, p.name, p.contract_amount, p.progress_rate,
       COALESCE((SELECT SUM(b.revised_budget) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS revised_budget,
       COALESCE((SELECT SUM(po.order_amount) FROM purchase_orders po WHERE po.project_id = p.id AND po.approval_status = 'approved' AND po.deleted_at IS NULL), 0) AS ordered_total,
       COALESCE((SELECT SUM(b.estimated_unordered) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS unordered_total,
       COALESCE((SELECT SUM(b.paid_amount) FROM budget_items b WHERE b.project_id = p.id AND b.deleted_at IS NULL), 0) AS paid_total,
       COALESCE((SELECT SUM(co.estimated_cost_amount) FROM change_orders co WHERE co.project_id = p.id AND co.budget_synced = 0 AND co.deleted_at IS NULL), 0) AS co_pending_cost
     FROM projects p
     WHERE p.organization_id = ? AND p.deleted_at IS NULL
     ORDER BY p.project_code ASC`,
    user.organization_id
  ).map((p) => {
    const baseForecast = p.ordered_total + p.unordered_total;
    // AI Risk-Adjusted EAC: incorporates unapproved change-order cost risk + 3% contingency on unordered portion
    const contingency = Math.round(p.unordered_total * 0.03);
    const eacCost = baseForecast + p.co_pending_cost + contingency;
    const eacProfit = p.contract_amount - eacCost;
    const eacMargin = p.contract_amount > 0 ? (eacProfit / p.contract_amount) * 100 : 0;
    const budgetBurnRate = p.revised_budget > 0 ? (p.ordered_total / p.revised_budget) * 100 : 0;
    const riskLevel =
      eacCost > p.revised_budget || eacMargin < 15
        ? "high"
        : eacMargin < 19 || p.co_pending_cost > 0
        ? "medium"
        : "low";
    return {
      ...p,
      base_forecast: baseForecast,
      contingency,
      eac_cost: eacCost,
      eac_profit: eacProfit,
      eac_margin: eacMargin,
      budget_burn_rate: budgetBurnRate,
      risk_level: riskLevel,
    };
  });

  return NextResponse.json({ unitPrices, forecasts });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await request.json();

  // 1. Parse quote text & compare against historical unit price DB
  if (body.mode === "parse_quote") {
    const unitPrices = queryAll<UnitPriceRecord>(
      `SELECT u.*, tc.name AS trade_name
       FROM unit_price_history u
       JOIN trade_categories tc ON tc.id = u.trade_category_id
       WHERE u.organization_id = ?`,
      user.organization_id
    );
    const result = analyzeQuoteText(
      String(body.raw_text ?? ""),
      String(body.project_type ?? "S造店舗新築"),
      unitPrices
    );
    return NextResponse.json(result);
  }

  // 2. Commit human-approved parsed quote lines into budget_items
  if (body.mode === "commit_quote_to_budget") {
    const projectId = String(body.project_id ?? "");
    const lines = Array.isArray(body.lines) ? body.lines : [];
    if (!projectId || lines.length === 0) {
      return NextResponse.json({ error: "現場と転記明細を指定してください。" }, { status: 400 });
    }
    let inserted = 0;
    for (const l of lines) {
      const amt = toInt(l.amount, 0);
      if (!l.item_name || amt <= 0) continue;
      execute(
        `INSERT INTO budget_items (
          id, organization_id, project_id, trade_category_id, item_name,
          contract_allocation, initial_budget, revised_budget, estimated_unordered,
          billed_amount, paid_amount, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`,
        newId("bdg"),
        user.organization_id,
        projectId,
        String(l.trade_category_id || "tr_08"),
        String(l.item_name),
        Math.round(amt * 1.25),
        amt,
        amt,
        amt,
        `AI見積読取・承認後に自動転記（${l.quantity}${l.unit} × ¥${Number(l.unit_price).toLocaleString("ja-JP")}）`
      );
      inserted++;
    }
    logAudit({
      organizationId: user.organization_id,
      user,
      action: "BULK_IMPORT",
      entityType: "budget_item",
      entityId: projectId,
      summary: `AI見積読取結果 ${inserted} 明細を人間承認により実行予算へ転記`,
    });
    return NextResponse.json({ inserted }, { status: 201 });
  }

  // 3. Automated Invoice vs Purchase Order Matching
  if (body.mode === "match_invoice") {
    const vendorName = String(body.vendor_name ?? "").trim();
    const invoiceAmount = toInt(body.invoice_amount, 0);
    const projectId = String(body.project_id ?? "");

    const orders = queryAll<{
      id: string;
      order_number: string;
      project_id: string;
      project_code: string;
      project_name: string;
      vendor_name: string;
      title: string;
      order_amount: number;
      approval_status: string;
    }>(
      `SELECT po.id, po.order_number, po.project_id, p.project_code, p.name AS project_name,
              v.company_name AS vendor_name, po.title, po.order_amount, po.approval_status
       FROM purchase_orders po
       JOIN projects p ON p.id = po.project_id
       JOIN vendors v ON v.id = po.vendor_id
       WHERE po.organization_id = ? AND po.deleted_at IS NULL`,
      user.organization_id
    );

    const candidates = orders.filter((o) => {
      const matchProj = !projectId || projectId === "all" || o.project_id === projectId;
      const matchVendor =
        !vendorName ||
        o.vendor_name.includes(vendorName) ||
        vendorName.includes(o.vendor_name.replace(/株式会社|有限会社/g, ""));
      return matchProj && matchVendor;
    });

    const matches = candidates.map((o) => {
      const diff = invoiceAmount - o.order_amount;
      const verdict =
        o.approval_status !== "approved"
          ? "unapproved_po"
          : diff === 0
          ? "exact_match"
          : diff > 0
          ? "over_billed"
          : "partial_or_under";
      return { ...o, invoice_amount: invoiceAmount, diff, verdict };
    });

    return NextResponse.json({
      matches,
      summary:
        matches.length === 0
          ? "該当する発注書が見つかりません（無発注施工・業者名相違の恐れ）"
          : matches.some((m) => m.verdict === "exact_match")
          ? "承認済発注書と金額が完全一致しました（支払処理OK）"
          : "発注金額との差異または未承認発注を検知しました（要確認）",
    });
  }

  return NextResponse.json({ error: "不正なモードです。" }, { status: 400 });
}
