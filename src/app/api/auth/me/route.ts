import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { queryAll } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null, users: [] }, { status: 200 });
  }
  const users = queryAll<{
    id: string;
    name: string;
    title: string;
    role: string;
    email: string;
  }>(
    `SELECT id, name, title, role, email FROM users WHERE organization_id = ? ORDER BY role ASC, name ASC`,
    user.organization_id
  );
  return NextResponse.json({ user, users });
}
