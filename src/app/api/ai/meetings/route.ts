import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { execute, newId, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { extractMeetingInsights } from "@/lib/ai-parsers";
import { getTodayJst } from "@/lib/types";

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") ?? "";

  let rows = queryAll<{
    id: string;
    organization_id: string;
    project_id: string;
    project_code: string;
    project_name: string;
    title: string;
    meeting_date: string;
    source_tool: string;
    participants: string;
    raw_transcript: string;
    summary: string;
    decisions_json: string;
    open_issues_json: string;
    carried_over_json: string;
    action_items_json: string;
    change_candidates_json: string;
    created_at: string;
  }>(
    `SELECT m.*, p.project_code, p.name AS project_name
     FROM meeting_notes m
     JOIN projects p ON p.id = m.project_id AND p.deleted_at IS NULL
     WHERE m.organization_id = ? AND m.deleted_at IS NULL
     ORDER BY m.meeting_date DESC, m.created_at DESC`,
    user.organization_id
  );

  if (projectId && projectId !== "all") {
    rows = rows.filter((r) => r.project_id === projectId);
  }

  const meetings = rows.map((r) => ({
    id: r.id,
    organization_id: r.organization_id,
    project_id: r.project_id,
    project_code: r.project_code,
    project_name: r.project_name,
    title: r.title,
    meeting_date: r.meeting_date,
    source_tool: r.source_tool,
    participants: r.participants,
    raw_transcript: r.raw_transcript,
    summary: r.summary,
    decisions: JSON.parse(r.decisions_json || "[]"),
    open_issues: JSON.parse(r.open_issues_json || "[]"),
    carried_over_issues: JSON.parse(r.carried_over_json || "[]"),
    action_items: JSON.parse(r.action_items_json || "[]"),
    change_candidates: JSON.parse(r.change_candidates_json || "[]"),
    created_at: r.created_at,
  }));

  return NextResponse.json({ meetings });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const projectId = String(body.project_id ?? "");
    const title = String(body.title ?? "").trim();
    const transcript = String(body.raw_transcript ?? "").trim();
    if (!projectId || !title || !transcript) {
      return NextResponse.json(
        { error: "現場・打合せタイトル・文字起こしテキストは必須です。" },
        { status: 400 }
      );
    }

    // Carry over unfinished open_issues from the latest prior meeting on the same project!
    const prev = queryOne<{ open_issues_json: string; title: string }>(
      `SELECT open_issues_json, title FROM meeting_notes
       WHERE organization_id = ? AND project_id = ? AND deleted_at IS NULL
       ORDER BY meeting_date DESC, created_at DESC LIMIT 1`,
      user.organization_id,
      projectId
    );
    let carriedOver: string[] = [];
    if (prev?.open_issues_json) {
      try {
        const prevIssues: string[] = JSON.parse(prev.open_issues_json);
        carriedOver = prevIssues.map((x) => `【前回引継ぎ】${x}`);
      } catch {
        carriedOver = [];
      }
    }

    const extracted = extractMeetingInsights(transcript, user.name);
    const id = newId("mtg");

    execute(
      `INSERT INTO meeting_notes (
        id, organization_id, project_id, title, meeting_date, source_tool,
        participants, raw_transcript, summary,
        decisions_json, open_issues_json, carried_over_json,
        action_items_json, change_candidates_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.organization_id,
      projectId,
      title,
      String(body.meeting_date || getTodayJst()),
      String(body.source_tool || "Plaud Note"),
      String(body.participants ?? ""),
      transcript,
      extracted.summary,
      JSON.stringify(extracted.decisions),
      JSON.stringify(extracted.openIssues),
      JSON.stringify(carriedOver),
      JSON.stringify(extracted.actionItems),
      JSON.stringify(extracted.changeCandidates)
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "meeting_note",
      entityId: id,
      summary: `AI議事録「${title}」を取込解析（タスク候補${extracted.actionItems.length}件・追加工事候補${extracted.changeCandidates.length}件抽出）`,
    });

    return NextResponse.json({ id, extracted, carriedOverCount: carriedOver.length }, { status: 201 });
  } catch (err) {
    console.error("Meeting POST error:", err);
    return NextResponse.json({ error: "議事録の解析・保存に失敗しました。" }, { status: 500 });
  }
}
