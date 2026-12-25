import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { execute, newId, queryAll, queryOne } from "@/lib/db";
import { logAudit } from "@/lib/auth";
import { getTodayJst, type PhotoPhase } from "@/lib/types";

function generateAiPhotoComment(tradeName: string, location: string, phase: PhotoPhase): string {
  const phasePhrase =
    phase === "before"
      ? "着工前の現況および墨出し・養生状況を確認。既存不具合や干渉物がないことを記録。"
      : phase === "during"
      ? "設計図書・仕様書通りの施工手順および寸法・納まりを確認。安全養生・品質とも良好。"
      : "施工完了後の仕上り・通り・レベル・動作試験を確認。指摘事項なし、次工程へ引渡し可能。";
  return `【${tradeName || "建築工事"}／${location || "施工箇所"}】${phasePhrase}`;
}

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") ?? "";
  const tradeId = searchParams.get("tradeId") ?? "";
  const phase = searchParams.get("phase") ?? "";

  let photos = queryAll<{
    id: string;
    organization_id: string;
    project_id: string;
    project_code: string;
    project_name: string;
    trade_category_id: string | null;
    trade_name: string | null;
    location_name: string;
    phase: PhotoPhase;
    taken_at: string;
    caption: string;
    ai_comment: string;
    image_data: string;
    created_at: string;
  }>(
    `SELECT ph.*, p.project_code, p.name AS project_name, tc.name AS trade_name
     FROM construction_photos ph
     JOIN projects p ON p.id = ph.project_id AND p.deleted_at IS NULL
     LEFT JOIN trade_categories tc ON tc.id = ph.trade_category_id
     WHERE ph.organization_id = ? AND ph.deleted_at IS NULL
     ORDER BY ph.taken_at DESC, ph.created_at DESC`,
    user.organization_id
  );

  // Detect missing photo phases (before / during / after) per (project + trade)
  const coverage = new Map<
    string,
    { project_code: string; project_name: string; trade_name: string; phases: Set<PhotoPhase> }
  >();
  for (const ph of photos) {
    if (projectId && projectId !== "all" && ph.project_id !== projectId) continue;
    const key = `${ph.project_id}__${ph.trade_category_id ?? "none"}`;
    const entry = coverage.get(key) ?? {
      project_code: ph.project_code,
      project_name: ph.project_name,
      trade_name: ph.trade_name || "一般",
      phases: new Set<PhotoPhase>(),
    };
    entry.phases.add(ph.phase);
    coverage.set(key, entry);
  }

  const missingCandidates: {
    project_code: string;
    project_name: string;
    trade_name: string;
    missing: PhotoPhase[];
  }[] = [];
  for (const entry of coverage.values()) {
    const missing: PhotoPhase[] = [];
    if (!entry.phases.has("before")) missing.push("before");
    if (!entry.phases.has("during")) missing.push("during");
    if (!entry.phases.has("after")) missing.push("after");
    if (missing.length > 0) {
      missingCandidates.push({
        project_code: entry.project_code,
        project_name: entry.project_name,
        trade_name: entry.trade_name,
        missing,
      });
    }
  }

  if (projectId && projectId !== "all") {
    photos = photos.filter((p) => p.project_id === projectId);
  }
  if (tradeId && tradeId !== "all") {
    photos = photos.filter((p) => p.trade_category_id === tradeId);
  }
  if (phase && phase !== "all") {
    photos = photos.filter((p) => p.phase === phase);
  }

  return NextResponse.json({ photos, missingCandidates });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const items = Array.isArray(body.photos) ? body.photos : [body];
    const createdIds: string[] = [];

    for (const item of items) {
      const projectId = String(item.project_id ?? "");
      if (!projectId) continue;
      const tradeId = item.trade_category_id || null;
      const trade = tradeId
        ? queryOne<{ name: string }>(`SELECT name FROM trade_categories WHERE id = ?`, tradeId)
        : null;
      const phase: PhotoPhase =
        item.phase === "before" || item.phase === "after" ? item.phase : "during";
      const location = String(item.location_name || "現場施工箇所");
      const caption = String(item.caption || `${trade?.name ?? "工事"} ${location}`);
      const aiComment =
        String(item.ai_comment || "").trim() ||
        generateAiPhotoComment(trade?.name ?? "", location, phase);

      const id = newId("pho");
      execute(
        `INSERT INTO construction_photos (
          id, organization_id, project_id, trade_category_id, location_name,
          phase, taken_at, caption, ai_comment, image_data
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        user.organization_id,
        projectId,
        tradeId,
        location,
        phase,
        String(item.taken_at || getTodayJst()),
        caption,
        aiComment,
        String(item.image_data || "")
      );
      createdIds.push(id);
    }

    if (createdIds.length === 0) {
      return NextResponse.json({ error: "登録対象の写真がありません。" }, { status: 400 });
    }

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "construction_photo",
      entityId: createdIds[0],
      summary: `工事写真 ${createdIds.length} 枚を一括登録（AIコメント自動生成）`,
    });

    return NextResponse.json({ ids: createdIds, count: createdIds.length }, { status: 201 });
  } catch (err) {
    console.error("Photo POST error:", err);
    return NextResponse.json({ error: "工事写真の登録に失敗しました。" }, { status: 500 });
  }
}
