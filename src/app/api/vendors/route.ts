import { NextResponse } from "next/server";
import { requireAuth, toInt } from "@/lib/api-helpers";
import { execute, newId, queryAll } from "@/lib/db";
import { logAudit } from "@/lib/auth";

export async function GET(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const trade = searchParams.get("trade") ?? "";
  const sort = searchParams.get("sort") ?? "name_asc";

  const rows = queryAll<{
    id: string;
    organization_id: string;
    company_name: string;
    contact_name: string;
    phone: string;
    email: string;
    trades_json: string;
    service_area: string;
    payment_terms: string;
    invoice_number: string;
    license_info: string;
    quality_rating: number;
    speed_rating: number;
    notes: string;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
    order_count: number;
    total_ordered_amount: number;
    rfq_count: number;
  }>(
    `SELECT v.*,
       COALESCE((SELECT COUNT(*) FROM purchase_orders po WHERE po.vendor_id = v.id AND po.approval_status = 'approved' AND po.deleted_at IS NULL), 0) AS order_count,
       COALESCE((SELECT SUM(po.order_amount) FROM purchase_orders po WHERE po.vendor_id = v.id AND po.approval_status = 'approved' AND po.deleted_at IS NULL), 0) AS total_ordered_amount,
       COALESCE((SELECT COUNT(*) FROM rfqs r WHERE r.vendor_id = v.id AND r.deleted_at IS NULL), 0) AS rfq_count
     FROM vendors v
     WHERE v.organization_id = ? AND v.deleted_at IS NULL`,
    user.organization_id
  );

  const quoteRows = queryAll<{
    vendor_id: string;
    project_name: string;
    trade_name: string;
    quoted_amount: number;
    work_start_date: string;
    status: string;
  }>(
    `SELECT r.vendor_id, p.name AS project_name, tc.name AS trade_name,
            r.quoted_amount, r.work_start_date, r.status
     FROM rfqs r
     JOIN projects p ON p.id = r.project_id
     JOIN trade_categories tc ON tc.id = r.trade_category_id
     WHERE r.organization_id = ? AND r.deleted_at IS NULL AND r.quoted_amount IS NOT NULL
     ORDER BY r.updated_at DESC`,
    user.organization_id
  );

  const quotesByVendor = new Map<string, typeof quoteRows>();
  for (const qr of quoteRows) {
    const list = quotesByVendor.get(qr.vendor_id) ?? [];
    list.push(qr);
    quotesByVendor.set(qr.vendor_id, list);
  }

  let vendors = rows.map((v) => {
    let trades: string[] = [];
    try {
      trades = JSON.parse(v.trades_json || "[]");
    } catch {
      trades = [];
    }
    return {
      ...v,
      trades,
      recent_quotes: (quotesByVendor.get(v.id) ?? []).slice(0, 5),
    };
  });

  if (q) {
    vendors = vendors.filter(
      (v) =>
        v.company_name.toLowerCase().includes(q) ||
        v.contact_name.toLowerCase().includes(q) ||
        v.service_area.toLowerCase().includes(q) ||
        v.invoice_number.toLowerCase().includes(q) ||
        v.trades.some((t) => t.toLowerCase().includes(q))
    );
  }
  if (trade && trade !== "all") {
    vendors = vendors.filter((v) => v.trades.includes(trade));
  }

  vendors.sort((a, b) => {
    switch (sort) {
      case "rating_desc":
        return b.quality_rating + b.speed_rating - (a.quality_rating + a.speed_rating);
      case "amount_desc":
        return b.total_ordered_amount - a.total_ordered_amount;
      default:
        return a.company_name.localeCompare(b.company_name, "ja");
    }
  });

  return NextResponse.json({ vendors });
}

export async function POST(request: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const companyName = String(body.company_name ?? "").trim();
    if (!companyName) {
      return NextResponse.json({ error: "会社名を入力してください。" }, { status: 400 });
    }
    const id = newId("vnd");
    const trades = Array.isArray(body.trades) ? body.trades : [];

    execute(
      `INSERT INTO vendors (
        id, organization_id, company_name, contact_name, phone, email,
        trades_json, service_area, payment_terms, invoice_number,
        license_info, quality_rating, speed_rating, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.organization_id,
      companyName,
      String(body.contact_name ?? ""),
      String(body.phone ?? ""),
      String(body.email ?? ""),
      JSON.stringify(trades),
      String(body.service_area ?? ""),
      String(body.payment_terms ?? "月末締め翌月末払い"),
      String(body.invoice_number ?? ""),
      String(body.license_info ?? ""),
      Math.max(1, Math.min(5, toInt(body.quality_rating, 4))),
      Math.max(1, Math.min(5, toInt(body.speed_rating, 4))),
      String(body.notes ?? "")
    );

    logAudit({
      organizationId: user.organization_id,
      user,
      action: "CREATE",
      entityType: "vendor",
      entityId: id,
      summary: `協力業者「${companyName}」を登録`,
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    console.error("Create vendor error:", err);
    return NextResponse.json({ error: "協力業者の登録に失敗しました。" }, { status: 500 });
  }
}
