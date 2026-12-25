import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { queryAll, queryOne } from "@/lib/db";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;
  const orgId = user.organization_id;

  const organization = queryOne(`SELECT * FROM organizations WHERE id = ?`, orgId);
  const backup = {
    exported_at: new Date().toISOString(),
    schema_version: "camel-works-os-v1.5",
    organization,
    users: queryAll(`SELECT id, email, name, title, role, created_at FROM users WHERE organization_id = ?`, orgId),
    trade_categories: queryAll(`SELECT * FROM trade_categories WHERE organization_id = ?`, orgId),
    projects: queryAll(`SELECT * FROM projects WHERE organization_id = ?`, orgId),
    vendors: queryAll(`SELECT * FROM vendors WHERE organization_id = ?`, orgId),
    budget_items: queryAll(`SELECT * FROM budget_items WHERE organization_id = ?`, orgId),
    rfqs: queryAll(`SELECT * FROM rfqs WHERE organization_id = ?`, orgId),
    purchase_orders: queryAll(`SELECT * FROM purchase_orders WHERE organization_id = ?`, orgId),
    tasks: queryAll(`SELECT * FROM tasks WHERE organization_id = ?`, orgId),
    bank_accounts: queryAll(`SELECT * FROM bank_accounts WHERE organization_id = ?`, orgId),
    fixed_costs: queryAll(`SELECT * FROM fixed_costs WHERE organization_id = ?`, orgId),
    cashflow_entries: queryAll(`SELECT * FROM cashflow_entries WHERE organization_id = ?`, orgId),
    change_orders: queryAll(`SELECT * FROM change_orders WHERE organization_id = ?`, orgId),
    schedule_items: queryAll(`SELECT * FROM schedule_items WHERE organization_id = ?`, orgId),
    field_documents: queryAll(`SELECT * FROM field_documents WHERE organization_id = ?`, orgId),
    meeting_notes: queryAll(`SELECT * FROM meeting_notes WHERE organization_id = ?`, orgId),
    unit_price_history: queryAll(`SELECT * FROM unit_price_history WHERE organization_id = ?`, orgId),
    construction_photos_count: queryAll(`SELECT id, project_id, location_name, phase, taken_at, caption FROM construction_photos WHERE organization_id = ?`, orgId),
    audit_logs: queryAll(`SELECT * FROM audit_logs WHERE organization_id = ? ORDER BY created_at DESC LIMIT 200`, orgId),
  };

  return NextResponse.json(backup);
}
