import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { addDays, diffDays, subtractDays } from "@/lib/types";

function skipHolidays(dateStr: string, holidaySet: Set<string>, skipSundays: boolean): string {
  let curr = dateStr;
  for (let guard = 0; guard < 30; guard++) {
    const d = new Date(`${curr}T00:00:00Z`);
    const isSunday = skipSundays && d.getUTCDay() === 0;
    if (!isSunday && !holidaySet.has(curr)) return curr;
    curr = addDays(curr, 1);
  }
  return curr;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = queryOne<{
    id: string;
    project_id: string;
    trade_category_id: string | null;
    title: string;
    start_date: string;
    end_date: string;
    duration_days: number;
  }>(
    `SELECT * FROM schedule_items WHERE id = ? AND organization_id = ? AND deleted_at IS NULL`,
    id,
    user.organization_id
  );
  if (!existing) {
    return NextResponse.json({ error: "工程が見つかりません。" }, { status: 404 });
  }

  const body = await request.json();
  const nextStart = body.start_date ?? existing.start_date;
  let nextEnd = body.end_date ?? existing.end_date;
  if (body.start_date && !body.end_date) {
    nextEnd = addDays(nextStart, Math.max(1, existing.duration_days) - 1);
  }
  const nextDuration = diffDays(nextStart, nextEnd);

  execute(
    `UPDATE schedule_items SET
       title = COALESCE(?, title),
       trade_category_id = COALESCE(?, trade_category_id),
       vendor_id = CASE WHEN ? = 1 THEN ? ELSE vendor_id END,
       start_date = ?,
       end_date = ?,
       duration_days = ?,
       progress_rate = COALESCE(?, progress_rate),
       man_days = COALESCE(?, man_days),
       predecessor_id = CASE WHEN ? = 1 THEN ? ELSE predecessor_id END,
       notes = COALESCE(?, notes),
       updated_at = datetime('now')
     WHERE id = ? AND organization_id = ?`,
    body.title !== undefined ? String(body.title) : null,
    body.trade_category_id !== undefined ? body.trade_category_id : null,
    body.vendor_id !== undefined ? 1 : 0,
    body.vendor_id || null,
    nextStart,
    nextEnd,
    nextDuration,
    body.progress_rate !== undefined ? Math.max(0, Math.min(100, toInt(body.progress_rate))) : null,
    body.man_days !== undefined ? toInt(body.man_days) : null,
    body.predecessor_id !== undefined ? 1 : 0,
    body.predecessor_id || null,
    body.notes !== undefined ? String(body.notes) : null,
    id,
    user.organization_id
  );

  // Cascade recalculate all dependent successor schedule items!
  const holidays = queryAll<{ holiday_date: string }>(
    `SELECT holiday_date FROM holidays WHERE organization_id = ?`,
    user.organization_id
  );
  const holidaySet = new Set(holidays.map((h) => h.holiday_date));
  const skipSundays = body.skip_sundays !== false;

  let cascadedCount = 0;
  let syncedRfqCount = 0;

  if (body.cascade !== false && (body.start_date || body.end_date)) {
    const queue: { id: string; end_date: string }[] = [{ id, end_date: nextEnd }];
    const visited = new Set<string>([id]);

    while (queue.length > 0) {
      const parent = queue.shift()!;
      const children = queryAll<{
        id: string;
        trade_category_id: string | null;
        start_date: string;
        end_date: string;
        duration_days: number;
      }>(
        `SELECT id, trade_category_id, start_date, end_date, duration_days
         FROM schedule_items
         WHERE predecessor_id = ? AND organization_id = ? AND deleted_at IS NULL`,
        parent.id,
        user.organization_id
      );

      for (const child of children) {
        if (visited.has(child.id)) continue;
        visited.add(child.id);
        const earliestStart = skipHolidays(addDays(parent.end_date, 1), holidaySet, skipSundays);
        if (earliestStart !== child.start_date) {
          const newChildEnd = addDays(earliestStart, Math.max(1, child.duration_days) - 1);
          execute(
            `UPDATE schedule_items SET start_date = ?, end_date = ?, updated_at = datetime('now') WHERE id = ?`,
            earliestStart,
            newChildEnd,
            child.id
          );
          cascadedCount++;
          queue.push({ id: child.id, end_date: newChildEnd });

          // Also sync linked RFQs reverse-calculated deadlines for shifted trade!
          if (child.trade_category_id) {
            syncedRfqCount += syncRfqDeadlines(
              user.organization_id,
              existing.project_id,
              child.trade_category_id,
              earliestStart
            );
          }
        }
      }
    }
  }

  // Sync linked RFQs for the edited item itself
  if (body.start_date && existing.trade_category_id) {
    syncedRfqCount += syncRfqDeadlines(
      user.organization_id,
      existing.project_id,
      existing.trade_category_id,
      nextStart
    );
  }

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "UPDATE",
    entityType: "schedule_item",
    entityId: id,
    summary: `工程「${body.title ?? existing.title}」を更新（${nextStart}〜${nextEnd}）${cascadedCount > 0 ? `／後続${cascadedCount}工程を自動再計算` : ""}${syncedRfqCount > 0 ? `／見積発注期限${syncedRfqCount}件連動更新` : ""}`,
  });

  return NextResponse.json({ ok: true, cascadedCount, syncedRfqCount });
}

function syncRfqDeadlines(
  orgId: string,
  projectId: string,
  tradeId: string,
  newWorkStart: string
): number {
  const trade = queryOne<{
    rfq_days_before: number;
    quote_due_days_before: number;
    decision_days_before: number;
    order_due_days_before: number;
    pre_meeting_days_before: number;
    final_check_days_before: number;
  }>(`SELECT * FROM trade_categories WHERE id = ?`, tradeId);
  if (!trade) return 0;

  const res = execute(
    `UPDATE rfqs SET
       work_start_date = ?,
       rfq_due_date = ?,
       quote_due_date = ?,
       decision_due_date = ?,
       order_due_date = ?,
       pre_meeting_date = ?,
       final_check_date = ?,
       updated_at = datetime('now')
     WHERE organization_id = ? AND project_id = ? AND trade_category_id = ? AND deleted_at IS NULL`,
    newWorkStart,
    subtractDays(newWorkStart, trade.rfq_days_before),
    subtractDays(newWorkStart, trade.quote_due_days_before),
    subtractDays(newWorkStart, trade.decision_days_before),
    subtractDays(newWorkStart, trade.order_due_days_before),
    subtractDays(newWorkStart, trade.pre_meeting_days_before),
    subtractDays(newWorkStart, trade.final_check_days_before),
    orgId,
    projectId,
    tradeId
  );
  return Number(res.changes ?? 0);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  execute(
    `UPDATE schedule_items SET deleted_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );
  return NextResponse.json({ ok: true });
}
