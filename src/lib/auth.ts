import crypto from "node:crypto";
import { cookies } from "next/headers";
import { execute, newId, queryOne } from "./db";
import type { SessionUser, UserRole } from "./types";

export const SESSION_COOKIE_NAME = "camel_works_session";

export async function createSession(userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  execute(
    `INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`,
    token,
    userId,
    expires
  );
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 14 * 24 * 60 * 60,
  });
  return token;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    execute(`DELETE FROM sessions WHERE token = ?`, token);
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const row = queryOne<{
    id: string;
    organization_id: string;
    organization_name: string;
    email: string;
    name: string;
    title: string;
    role: UserRole;
    expires_at: string;
  }>(
    `SELECT u.id, u.organization_id, o.name AS organization_name, u.email, u.name, u.title, u.role, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN organizations o ON o.id = u.organization_id
     WHERE s.token = ?`,
    token
  );

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    execute(`DELETE FROM sessions WHERE token = ?`, token);
    return null;
  }

  return {
    id: row.id,
    organization_id: row.organization_id,
    organization_name: row.organization_name,
    email: row.email,
    name: row.name,
    title: row.title,
    role: row.role,
  };
}

export function logAudit(params: {
  organizationId: string;
  user: SessionUser;
  action: "CREATE" | "UPDATE" | "DELETE" | "RESTORE" | "APPROVE" | "REJECT" | "BULK_IMPORT";
  entityType: string;
  entityId: string;
  summary: string;
  diff?: unknown;
}) {
  execute(
    `INSERT INTO audit_logs (id, organization_id, user_id, user_name, action, entity_type, entity_id, summary, diff_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    newId("log"),
    params.organizationId,
    params.user.id,
    params.user.name,
    params.action,
    params.entityType,
    params.entityId,
    params.summary,
    params.diff ? JSON.stringify(params.diff) : null
  );
}
