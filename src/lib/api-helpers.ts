import { NextResponse } from "next/server";
import { getCurrentUser } from "./auth";
import type { SessionUser } from "./types";

export async function requireAuth(): Promise<
  { user: SessionUser; error: null } | { user: null; error: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "認証が必要です。ログインしてください。" },
        { status: 401 }
      ),
    };
  }
  return { user, error: null };
}

export function toInt(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return Math.round(val);
  if (typeof val === "string") {
    const cleaned = val.replace(/[,¥￥\s]/g, "");
    if (!cleaned) return fallback;
    const n = Number(cleaned);
    if (Number.isFinite(n)) return Math.round(n);
  }
  return fallback;
}

export function toNullableInt(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const cleaned = String(val).replace(/[,¥￥\s]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : null;
}
