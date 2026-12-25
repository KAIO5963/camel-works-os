import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, newId, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { getTodayJst } from "@/lib/types";

const PREFIX_MAP: Record<string, string> = {
  daily_report: "DR",
  weekly_report: "WR",
  rfi: "RFI",
  checklist: "CHK",
  safety_doc: "SAF",
  handover_doc: "HND",
};

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") ?? "";
  const docType = searchParams.get("docType") ?? "";

  let docs = queryAll<Record<string, unknown>>(
    `SELECT d.*, p.project_code, p.name AS project_name
     FROM field_documents d
     JOIN projects p ON p.id = d.project_id AND p.deleted_at IS NULL
     WHERE d.organization_id = ? AND d.deleted_at IS NULL
     ORDER BY d.doc_date DESC, d.created_at DESC`,
    user.organization_id
  );

  if (projectId && projectId !== "all") {
    docs = docs.filter((d) => d.project_id === projectId);
  }
  if (docType && docType !== "all") {
    docs = docs.filter((d) => d.doc_type === docType);
  }

  return NextResponse.json({ documents: docs });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const projectId = String(body.project_id ?? "");
    if (!projectId) {
      return NextResponse.json({ error: "対象現場を選択してください。" }, { status: 400 });
    }

    const proj = queryOne<{ project_code: string; name: string; progress_rate: number; end_date: string }>(
      `SELECT project_code, name, progress_rate, end_date FROM projects WHERE id = ?`,
      projectId
    );
    const today = getTodayJst();

    // Auto-generate Weekly Report straight from live DB data!
    if (body.action === "generate_weekly") {
      const doneTasks = queryAll<{ title: string; due_date: string }>(
        `SELECT title, due_date FROM tasks WHERE project_id = ? AND status = 'done' AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 6`,
        projectId
      );
      const openTasks = queryAll<{ title: string; due_date: string }>(
        `SELECT title, due_date FROM tasks WHERE project_id = ? AND status != 'done' AND deleted_at IS NULL ORDER BY due_date ASC LIMIT 6`,
        projectId
      );
      const schedules = queryAll<{ title: string; start_date: string; end_date: string; progress_rate: number }>(
        `SELECT title, start_date, end_date, progress_rate FROM schedule_items WHERE project_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC`,
        projectId
      );
      const dailyWorkers = queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(workers_count), 0) AS total FROM field_documents WHERE project_id = ? AND doc_type = 'daily_report' AND deleted_at IS NULL`,
        projectId
      );

      const id = newId("doc");
      const docNumber = `WR-${today.replace(/-/g, "")}`;
      const title = `${proj?.name ?? "現場"} 週間工事報告書（${today}）`;
      const content = {
        progress_rate: proj?.progress_rate ?? 0,
        end_date: proj?.end_date ?? "",
        total_workers: dailyWorkers?.total ?? 0,
        done_tasks: doneTasks.map((t) => `${t.title}（${t.due_date}）`),
        next_tasks: openTasks.map((t) => `${t.title}（期限 ${t.due_date}）`),
        active_schedules: schedules
          .filter((s) => s.progress_rate < 100)
          .slice(0, 5)
          .map((s) => `${s.title}（${s.start_date}〜${s.end_date} / 進捗${s.progress_rate}%）`),
      };

      execute(
        `INSERT INTO field_documents (
          id, organization_id, project_id, doc_type, doc_number, title,
          doc_date, status, weather, workers_count, content_json, notes, created_by_name
        ) VALUES (?, ?, ?, 'weekly_report', ?, ?, ?, 'submitted', '', ?, ?, ?, ?)`,
        id,
        user.organization_id,
        projectId,
        docNumber,
        title,
        today,
        dailyWorkers?.total ?? 0,
        JSON.stringify(content),
        "DBの実績データ（工程・タスク・日報）から自動集約生成",
        user.name
      );

      logAudit({
        organizationId: user.organization_id,
        user,
        action: "CREATE",
        entityType: "field_document",
        entityId: id,
        summary: `週間工事報告書「${title}」をDB実績から自動生成`,
      });

      return NextResponse.json({ id, doc_number: docNumber }, { status: 201 });
    }

    const docType = String(body.doc_type || "daily_report");
    const title = String(body.title ?? "").trim();
    if (!title) {
      return NextResponse.json({ error: "書類タイトルを入力してください。" }, { status: 400 });
    }

    const prefix = PREFIX_MAP[docType] ?? "DOC";
    const year = new Date().getFullYear();
    const count = queryOne<{ c: number }>(
      `SELECT COUNT(*) AS c FROM field_documents WHERE doc_type = ? AND organization_id = ?`,
      docType,
      user.organization_id
    );
    const docNumber = `${prefix}-${year}-${String((count?.c ?? 0) + 1).padStart(3, "0")}`;
    const id = newId("doc");

    execute(
      `INSERT INTO field_documents (
        id, organization_id, project_id, doc_type, doc_number, title,
        doc_date, status, weather, workers_count, content_json, notes, created_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.organization_id,
      projectId,
      docType,
      docNumber,
      title,
      String(body.doc_date || today),
      String(body.status || "open"),
      String(body.weather ?? ""),
      toInt(body.workers_count, 0),
      typeof body.content_json === "string"
        ? body.content_json
        : JSON.stringify(body.content ?? {}),
      String(body.notes ?? ""),
      user.name
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "field_document",
      entityId: id,
      summary: `現場帳票 ${docNumber}「${title}」を作成`,
    });

    return NextResponse.json({ id, doc_number: docNumber }, { status: 201 });
  } catch (err) {
    console.error("Document POST error:", err);
    return NextResponse.json({ error: "書類の作成に失敗しました。" }, { status: 500 });
  }
}
