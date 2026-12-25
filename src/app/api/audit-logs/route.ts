import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { queryAll } from "@/lib/db";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const logs = queryAll(
    `SELECT * FROM audit_logs WHERE organization_id = ? ORDER BY created_at DESC LIMIT 100`,
    user.organization_id
  );
  return NextResponse.json({ logs });
}
