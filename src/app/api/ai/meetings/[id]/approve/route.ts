import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { execute, newId, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import {
  getTodayJst,
  type ExtractedActionItem,
  type ExtractedChangeCandidate,
} from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const mtg = queryOne<{
    id: string;
    project_id: string;
    title: string;
    action_items_json: string;
    change_candidates_json: string;
  }>(
    `SELECT * FROM meeting_notes WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!mtg) {
    return NextResponse.json({ error: "議事録が見つかりません。" }, { status: 404 });
  }

  const body = await request.json();

  if (body.kind === "task") {
    const actions: ExtractedActionItem[] = JSON.parse(mtg.action_items_json || "[]");
    const target = actions.find((a) => a.id === body.item_id);
    if (!target) return NextResponse.json({ error: "対象タスク候補が見つかりません。" }, { status: 404 });
    if (target.approved) return NextResponse.json({ ok: true, alreadyApproved: true });

    const taskId = newId("tsk");
    const taskTitle = String(body.title ?? target.title);
    const dueDate = String(body.due_date ?? target.due_date ?? getTodayJst());

    execute(
      `INSERT INTO tasks (
        id, organization_id, project_id, assignee_user_id, title,
        category, priority, status, due_date, source_type, source_id, notes
      ) VALUES (?, ?, ?, ?, ?, '現場管理', 'high', 'todo', ?, 'ai', ?, ?)`,
      taskId,
      user.organization_id,
      mtg.project_id,
      user.id,
      taskTitle,
      dueDate,
      mtg.id,
      `AI議事録「${mtg.title}」から人間承認により登録`
    );

    target.approved = true;
    target.title = taskTitle;
    target.due_date = dueDate;
    target.linked_task_id = taskId;

    execute(
      `UPDATE meeting_notes SET action_items_json = ?, updated_at = datetime('now') WHERE id = ?`,
      JSON.stringify(actions),
      mtg.id
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "APPROVE",
      entityType: "task",
      entityId: taskId,
      summary: `AI議事録抽出タスク「${taskTitle}」を人間承認しタスク管理へ正式登録`,
    });

    return NextResponse.json({ ok: true, task_id: taskId });
  }

  if (body.kind === "change_order") {
    const cands: ExtractedChangeCandidate[] = JSON.parse(mtg.change_candidates_json || "[]");
    const target = cands.find((c) => c.id === body.item_id);
    if (!target) return NextResponse.json({ error: "対象追加工事候補が見つかりません。" }, { status: 404 });
    if (target.approved) return NextResponse.json({ ok: true, alreadyApproved: true });

    const year = new Date().getFullYear();
    const prefix = `CO-${year}-`;
    const latest = queryOne<{ change_number: string }>(
      `SELECT change_number FROM change_orders WHERE change_number LIKE ? ORDER BY change_number DESC LIMIT 1`,
      `${prefix}%`
    );
    const seq = latest ? Number(latest.change_number.replace(prefix, "")) + 1 : 1;
    const changeNumber = `${prefix}${String(seq).padStart(3, "0")}`;

    const coId = newId("co");
    const coTitle = String(body.title ?? target.title);
    const salesAmt = Number(body.estimated_sales_amount ?? target.estimated_sales_amount) || 0;
    const costAmt = Number(body.estimated_cost_amount ?? target.estimated_cost_amount) || 0;

    execute(
      `INSERT INTO change_orders (
        id, organization_id, change_number, project_id, title, reason,
        source_channel, status, estimated_sales_amount, estimated_cost_amount,
        occurred_date, notes
      ) VALUES (?, ?, ?, ?, ?, ?, 'AI議事録抽出（Plaud）', 'occurred', ?, ?, ?, ?)`,
      coId,
      user.organization_id,
      changeNumber,
      mtg.project_id,
      coTitle,
      target.reason,
      salesAmt,
      costAmt,
      getTodayJst(),
      `AI議事録「${mtg.title}」から人間承認により起票`
    );

    target.approved = true;
    target.title = coTitle;
    target.estimated_sales_amount = salesAmt;
    target.estimated_cost_amount = costAmt;
    target.linked_co_id = coId;

    execute(
      `UPDATE meeting_notes SET change_candidates_json = ?, updated_at = datetime('now') WHERE id = ?`,
      JSON.stringify(cands),
      mtg.id
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "APPROVE",
      entityType: "change_order",
      entityId: coId,
      summary: `AI議事録の追加工事候補を人間承認し ${changeNumber}「${coTitle}」を起票`,
    });

    return NextResponse.json({ ok: true, change_order_id: coId, change_number: changeNumber });
  }

  return NextResponse.json({ error: "不正な承認種別です。" }, { status: 400 });
}
