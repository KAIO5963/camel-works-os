import { NextResponse } from "next/server";
import { queryOne, verifyPassword } from "@/lib/db";
import { createSession } from "@/lib/auth";
import type { UserRole } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "メールアドレスとパスワードを入力してください。" },
        { status: 400 }
      );
    }

    const user = queryOne<{
      id: string;
      organization_id: string;
      email: string;
      name: string;
      title: string;
      role: UserRole;
      password_hash: string;
    }>(
      `SELECT id, organization_id, email, name, title, role, password_hash FROM users WHERE lower(email) = ?`,
      email
    );

    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: "メールアドレスまたはパスワードが正しくありません。" },
        { status: 401 }
      );
    }

    await createSession(user.id);
    return NextResponse.json({
      user: {
        id: user.id,
        organization_id: user.organization_id,
        email: user.email,
        name: user.name,
        title: user.title,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "ログイン処理でエラーが発生しました。" },
      { status: 500 }
    );
  }
}
