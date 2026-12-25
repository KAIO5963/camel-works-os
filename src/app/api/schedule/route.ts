import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, newId, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { addDays, diffDays, getTodayJst } from "@/lib/types";

const SCHEDULE_TEMPLATES: Record<
  string,
  { tradeId: string; title: string; duration: number; manDays: number; offsetFromPrev: number }[]
> = {
  steel_store: [
    { tradeId: "tr_01", title: "仮囲い・仮設電気水道・墨出し", duration: 10, manDays: 16, offsetFromPrev: 0 },
    { tradeId: "tr_03", title: "掘削・基礎配筋・基礎コンクリート打設", duration: 30, manDays: 80, offsetFromPrev: 1 },
    { tradeId: "tr_04", title: "S造鉄骨建方・本締め・超音波検査", duration: 18, manDays: 54, offsetFromPrev: 1 },
    { tradeId: "tr_05", title: "折板屋根・外壁パネル・シーリング", duration: 25, manDays: 70, offsetFromPrev: 1 },
    { tradeId: "tr_11", title: "電気先行配線・照明器具取付", duration: 30, manDays: 60, offsetFromPrev: -15 },
    { tradeId: "tr_08", title: "店舗内装仕上（LGS・PB・床・塗装）", duration: 28, manDays: 95, offsetFromPrev: -10 },
    { tradeId: "tr_12", title: "給排水衛生・空調設備・試運転", duration: 22, manDays: 48, offsetFromPrev: -20 },
    { tradeId: "tr_14", title: "足場解体・外構舗装・完了検査・引渡", duration: 15, manDays: 35, offsetFromPrev: 1 },
  ],
  interior_renovation: [
    { tradeId: "tr_01", title: "養生・既存解体・産廃搬出", duration: 8, manDays: 24, offsetFromPrev: 0 },
    { tradeId: "tr_11", title: "電気・給排水・空調 先行配管配線", duration: 12, manDays: 30, offsetFromPrev: 1 },
    { tradeId: "tr_08", title: "LGS間仕切・ボード貼り・造作工事", duration: 16, manDays: 48, offsetFromPrev: -4 },
    { tradeId: "tr_06", title: "建具・フロントサッシ・什器取付", duration: 10, manDays: 24, offsetFromPrev: -3 },
    { tradeId: "tr_09", title: "塗装・クロス・床長尺シート仕上", duration: 12, manDays: 36, offsetFromPrev: 1 },
    { tradeId: "tr_11", title: "器具付け・美装クリーニング・引渡検査", duration: 7, manDays: 18, offsetFromPrev: 1 },
  ],
};

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") ?? "";

  let items = queryAll<Record<string, unknown>>(
    `SELECT s.*,
       p.project_code, p.name AS project_name,
       tc.name AS trade_name, tc.rfq_days_before, tc.order_due_days_before,
       v.company_name AS vendor_name
     FROM schedule_items s
     JOIN projects p ON p.id = s.project_id AND p.deleted_at IS NULL
     LEFT JOIN trade_categories tc ON tc.id = s.trade_category_id
     LEFT JOIN vendors v ON v.id = s.vendor_id
     WHERE s.organization_id = ? AND s.deleted_at IS NULL
     ORDER BY s.project_id ASC, s.sort_order ASC, s.start_date ASC`,
    user.organization_id
  );

  if (projectId && projectId !== "all") {
    items = items.filter((i) => i.project_id === projectId);
  }

  const holidays = queryAll<{ id: string; holiday_date: string; name: string }>(
    `SELECT id, holiday_date, name FROM holidays WHERE organization_id = ? ORDER BY holiday_date ASC`,
    user.organization_id
  );

  return NextResponse.json({ items, holidays });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();

    // Action 1: Add custom holiday
    if (body.action === "add_holiday") {
      const holidayDate = String(body.holiday_date ?? "");
      const name = String(body.name ?? "休工日").trim();
      if (!holidayDate) {
        return NextResponse.json({ error: "日付を指定してください。" }, { status: 400 });
      }
      const id = newId("hol");
      execute(
        `INSERT INTO holidays (id, organization_id, holiday_date, name) VALUES (?, ?, ?, ?)`,
        id,
        user.organization_id,
        holidayDate,
        name
      );
      return NextResponse.json({ id }, { status: 201 });
    }

    // Action 2: Apply construction schedule template to a project
    if (body.action === "apply_template") {
      const projectId = String(body.project_id ?? "");
      const templateKey = String(body.template ?? "steel_store");
      const preset = SCHEDULE_TEMPLATES[templateKey];
      if (!projectId || !preset) {
        return NextResponse.json({ error: "現場とテンプレートを選択してください。" }, { status: 400 });
      }
      const proj = queryOne<{ start_date: string; name: string }>(
        `SELECT start_date, name FROM projects WHERE id = ? AND organization_id = ?`,
        projectId,
        user.organization_id
      );
      let cursor = String(body.start_date || proj?.start_date || getTodayJst());
      let prevId: string | null = null;
      let prevEnd = cursor;
      let order = 1;

      for (const step of preset) {
        const start = prevId ? addDays(prevEnd, step.offsetFromPrev) : cursor;
        const end = addDays(start, step.duration - 1);
        const id = newId("sch");
        execute(
          `INSERT INTO schedule_items (
            id, organization_id, project_id, trade_category_id, title,
            start_date, end_date, duration_days, progress_rate, man_days,
            predecessor_id, sort_order, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
          id,
          user.organization_id,
          projectId,
          step.tradeId,
          step.title,
          start,
          end,
          step.duration,
          step.manDays,
          prevId,
          order++,
          "テンプレート工程から自動生成"
        );
        prevId = id;
        prevEnd = end;
        cursor = start;
      }

      logAudit({
        organizationId: user.organization_id,
        user,
        action: "CREATE",
        entityType: "schedule_item",
        entityId: projectId,
        summary: `現場「${proj?.name ?? projectId}」へ工程テンプレート（${preset.length}工程・依存関係付）を一括生成`,
      });

      return NextResponse.json({ created: preset.length }, { status: 201 });
    }

    // Standard single schedule item creation
    const projectId = String(body.project_id ?? "");
    const title = String(body.title ?? "").trim();
    const startDate = String(body.start_date ?? getTodayJst());
    const endDate = String(body.end_date || addDays(startDate, Math.max(1, toInt(body.duration_days, 10)) - 1));
    if (!projectId || !title) {
      return NextResponse.json({ error: "現場と工程名は必須です。" }, { status: 400 });
    }

    const duration = diffDays(startDate, endDate);
    const id = newId("sch");
    const maxSort = queryOne<{ m: number }>(
      `SELECT COALESCE(MAX(sort_order), 0) AS m FROM schedule_items WHERE project_id = ?`,
      projectId
    );

    execute(
      `INSERT INTO schedule_items (
        id, organization_id, project_id, trade_category_id, vendor_id,
        title, start_date, end_date, duration_days, progress_rate,
        man_days, predecessor_id, sort_order, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.organization_id,
      projectId,
      body.trade_category_id || null,
      body.vendor_id || null,
      title,
      startDate,
      endDate,
      duration,
      Math.max(0, Math.min(100, toInt(body.progress_rate, 0))),
      toInt(body.man_days, 10),
      body.predecessor_id || null,
      (maxSort?.m ?? 0) + 1,
      String(body.notes ?? "")
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "schedule_item",
      entityId: id,
      summary: `工程「${title}」（${startDate}〜${endDate}）を追加`,
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    console.error("Schedule POST error:", err);
    return NextResponse.json({ error: "工程の登録に失敗しました。" }, { status: 500 });
  }
}
