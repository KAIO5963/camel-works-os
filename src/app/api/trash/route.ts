import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { execute, queryAll } from "@/lib/db";
import { logAudit } from "@/lib/auth";

const ENTITY_TABLES: Record<string, { table: string; labelCol: string; label: string }> = {
  project: { table: "projects", labelCol: "name", label: "案件" },
  vendor: { table: "vendors", labelCol: "company_name", label: "協力業者" },
  budget_item: { table: "budget_items", labelCol: "item_name", label: "実行予算明細" },
  rfq: { table: "rfqs", labelCol: "title", label: "見積依頼" },
  purchase_order: { table: "purchase_orders", labelCol: "title", label: "発注書" },
  task: { table: "tasks", labelCol: "title", label: "タスク" },
  cashflow_entry: { table: "cashflow_entries", labelCol: "title", label: "入出金データ" },
  change_order: { table: "change_orders", labelCol: "title", label: "追加変更工事" },
  schedule_item: { table: "schedule_items", labelCol: "title", label: "工程" },
  field_document: { table: "field_documents", labelCol: "title", label: "現場帳票" },
  meeting_note: { table: "meeting_notes", labelCol: "title", label: "AI議事録" },
  construction_photo: { table: "construction_photos", labelCol: "caption", label: "工事写真" },
};

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const items: {
    entity_type: string;
    entity_label: string;
    id: string;
    name: string;
    deleted_at: string;
  }[] = [];

  for (const [entityType, meta] of Object.entries(ENTITY_TABLES)) {
    const rows = queryAll<{ id: string; name: string; deleted_at: string }>(
      `SELECT id, ${meta.labelCol} AS name, deleted_at FROM ${meta.table} WHERE organization_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`,
      user.organization_id
    );
    for (const r of rows) {
      items.push({
        entity_type: entityType,
        entity_label: meta.label,
        id: r.id,
        name: r.name,
        deleted_at: r.deleted_at,
      });
    }
  }

  items.sort((a, b) => b.deleted_at.localeCompare(a.deleted_at));
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await request.json();
  const entityType = String(body.entity_type ?? "");
  const id = String(body.id ?? "");
  const meta = ENTITY_TABLES[entityType];
  if (!meta || !id) {
    return NextResponse.json({ error: "復元対象が不正です。" }, { status: 400 });
  }

  execute(
    `UPDATE ${meta.table} SET deleted_at = NULL, updated_at = datetime('now') WHERE id = ? AND organization_id = ?`,
    id,
    user.organization_id
  );

  logAudit({
    organizationId: user.organization_id,
    user,
    action: "RESTORE",
    entityType,
    entityId: id,
    summary: `${meta.label}（ID: ${id}）をゴミ箱から復元`,
  });

  return NextResponse.json({ ok: true });
}
