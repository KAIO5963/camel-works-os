import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, newId, queryAll } from "@/lib/db";
import { logAudit } from "@/lib/auth";

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const projectId = String(body.project_id ?? "");
    const rawText = String(body.tsv ?? "").trim();

    if (!projectId || !rawText) {
      return NextResponse.json(
        { error: "対象案件と貼り付けデータを指定してください。" },
        { status: 400 }
      );
    }

    const trades = queryAll<{ id: string; name: string }>(
      `SELECT id, name FROM trade_categories WHERE organization_id = ? ORDER BY sort_order ASC`,
      user.organization_id
    );
    const defaultTradeId = trades[0]?.id ?? "tr_08";

    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    let inserted = 0;
    for (const line of lines) {
      // Columns: 工種名, 明細名称, 請負配賦額, 当初実行予算, 変更実行予算(任意), 未発注見込(任意), 備考(任意)
      const cols = line.includes("\t") ? line.split("\t") : line.split(",");
      if (cols.length < 2) continue;
      // Skip header line if detected
      if (cols[0].includes("工種") && cols[1].includes("明細")) continue;

      const tradeText = (cols[0] ?? "").trim();
      const itemName = (cols[1] ?? "").trim();
      if (!itemName) continue;

      const matchedTrade =
        trades.find(
          (t) =>
            t.name === tradeText ||
            t.name.includes(tradeText) ||
            tradeText.includes(t.name.slice(0, 2))
        ) ?? trades.find((t) => t.id === defaultTradeId);

      const contractAlloc = toInt(cols[2], 0);
      const initialBudget = toInt(cols[3], 0);
      const revisedBudget = cols[4] && cols[4].trim() !== "" ? toInt(cols[4], initialBudget) : initialBudget;
      const unordered = cols[5] && cols[5].trim() !== "" ? toInt(cols[5], revisedBudget) : revisedBudget;
      const notes = (cols[6] ?? "Excel一括貼り付け取込").trim();

      execute(
        `INSERT INTO budget_items (
          id, organization_id, project_id, trade_category_id, item_name,
          contract_allocation, initial_budget, revised_budget, estimated_unordered,
          billed_amount, paid_amount, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`,
        newId("bdg"),
        user.organization_id,
        projectId,
        matchedTrade?.id ?? defaultTradeId,
        itemName,
        contractAlloc,
        initialBudget,
        revisedBudget,
        unordered,
        notes
      );
      inserted++;
    }

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "BULK_IMPORT",
      entityType: "budget_item",
      entityId: projectId,
      summary: `実行予算へExcel/CSVデータを ${inserted} 件一括貼り付け登録`,
    });

    return NextResponse.json({ inserted }, { status: 201 });
  } catch (err) {
    console.error("Bulk budget import error:", err);
    return NextResponse.json({ error: "一括貼り付けの取込に失敗しました。" }, { status: 500 });
  }
}
