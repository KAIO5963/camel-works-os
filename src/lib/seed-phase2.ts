import type { DatabaseSync } from "node:sqlite";

export function seedPhase2Data(db: DatabaseSync) {
  const orgId = "org_camel";

  // Bank Account (current balance as of Dec 2026)
  db.prepare(`
    INSERT INTO bank_accounts (
      id, organization_id, bank_name, branch_name, account_type,
      current_balance, safety_threshold, as_of_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    "bnk_01",
    orgId,
    "千葉銀行",
    "柏支店",
    "普通",
    28400000,
    15000000,
    "2026-12-22"
  );

  // Monthly Fixed Costs
  const insertFixed = db.prepare(`
    INSERT INTO fixed_costs (
      id, organization_id, name, category, monthly_amount, pay_day, active, notes
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);
  insertFixed.run("fix_01", orgId, "役員報酬・社員給与・社会保険", "人件費", 1350000, 25, "代表1名・現場監督1名・事務1名");
  insertFixed.run("fix_02", orgId, "柏オフィス賃料・駐車場", "事務所費", 185000, 27, "倉庫兼事務所");
  insertFixed.run("fix_03", orgId, "社用車リース・ガソリン・ETC（2台）", "車両費", 145000, 27, "現場巡回用バン2台");
  insertFixed.run("fix_04", orgId, "請負業者賠償責任保険・労災上乗せ", "保険料", 95000, 26, "年額月割計上");
  insertFixed.run("fix_05", orgId, "通信費・CAD/クラウド・顧問税理士", "管理費", 125000, 28, "税理士顧問料含む");

  // Cashflow Entries (Inflow = Client Invoices, Outflow = Subcontractor Payments)
  const insertCf = db.prepare(`
    INSERT INTO cashflow_entries (
      id, organization_id, entry_number, entry_type, project_id, vendor_id,
      purchase_order_id, change_order_id, counterparty_name, title, category,
      payment_terms, billing_date, planned_date, actual_date,
      planned_amount, actual_amount, status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // --- Client Inflows (着手金・中間金・竣工金) ---
  insertCf.run("cf_in_01", orgId, "INV-2026-0001", "inflow", "prj_01", null, null, null, "株式会社アオバドラッグ開発部", "柏の葉店 新築工事 着手金（30%）", "請負代金（着手金）", "月末締め翌月末払い", "2026-10-31", "2026-11-30", "2026-11-30", 29400000, 29400000, "settled", "入金確認済");
  insertCf.run("cf_in_02", orgId, "INV-2026-0002", "inflow", "prj_01", null, null, null, "株式会社アオバドラッグ開発部", "柏の葉店 新築工事 中間金（上棟時30%）", "請負代金（中間金）", "月末締め翌月末払い", "2026-11-30", "2026-12-28", null, 29400000, null, "billed", "請求書発行済・12/28入金予定");
  insertCf.run("cf_in_03", orgId, "INV-2026-0003", "inflow", "prj_01", null, null, null, "株式会社アオバドラッグ開発部", "柏の葉店 新築工事 竣工金（40%）", "請負代金（竣工金）", "月末締め翌月末払い", "2027-02-28", "2027-03-31", null, 39200000, null, "planned", "2月末引渡後請求");

  insertCf.run("cf_in_04", orgId, "INV-2026-0004", "inflow", "prj_02", null, null, null, "株式会社モリノオカ・フーズ", "流山おおたかの森店 着手金（30%）", "請負代金（着手金）", "月末締め翌月末払い", "2026-11-30", "2026-12-28", "2026-12-21", 19350000, 19350000, "settled", "前倒し入金確認済");
  insertCf.run("cf_in_05", orgId, "INV-2026-0005", "inflow", "prj_02", null, null, null, "株式会社モリノオカ・フーズ", "流山おおたかの森店 中間金（上棟時30%）", "請負代金（中間金）", "月末締め翌月末払い", "2027-01-31", "2027-02-28", null, 19350000, null, "planned", "1月中旬上棟予定");
  insertCf.run("cf_in_06", orgId, "INV-2026-0006", "inflow", "prj_02", null, null, null, "株式会社モリノオカ・フーズ", "流山おおたかの森店 竣工金（40%）", "請負代金（竣工金）", "月末締め翌月末払い", "2027-03-31", "2027-04-30", null, 25800000, null, "planned", "3月末引渡予定");

  insertCf.run("cf_in_07", orgId, "INV-2026-0007", "inflow", "prj_03", null, null, null, "株式会社ルミナリテール", "南青山LUMINA 内装改修 着手金（50%）", "請負代金（着手金）", "月末締め翌月末払い", "2026-11-15", "2026-12-25", null, 14200000, null, "billed", "12/25入金予定");
  insertCf.run("cf_in_08", orgId, "INV-2026-0008", "inflow", "prj_03", null, null, null, "株式会社ルミナリテール", "南青山LUMINA 内装改修 竣工金（50%）", "請負代金（竣工金）", "月末締め翌月末払い", "2027-01-20", "2027-02-28", null, 14200000, null, "planned", "1/20引渡後請求");

  insertCf.run("cf_in_09", orgId, "INV-2026-0009", "inflow", "prj_04", null, null, null, "医療法人社団 蒼穹会", "つくばクリニック 改修 着手金（30%）", "請負代金（着手金）", "月末締め翌月末払い", "2027-01-15", "2027-02-28", null, 12600000, null, "planned", "着工時請求");
  insertCf.run("cf_in_10", orgId, "INV-2026-0010", "inflow", "prj_04", null, null, null, "医療法人社団 蒼穹会", "つくばクリニック 改修 中間・竣工金（70%）", "請負代金（竣工金）", "月末締め翌月末払い", "2027-04-15", "2027-05-31", null, 29400000, null, "planned", "4月中旬引渡");

  // --- Subcontractor Outflows (外注支払予定・実績) ---
  insertCf.run("cf_out_01", orgId, "PAY-2026-0001", "outflow", "prj_01", "vnd_01", "po_03", null, "株式会社東葛鉄工所", "柏の葉店 鉄骨製作・建方 出来高払（70%）", "外注工事費", "月末締め翌月末払い（現金100%）", "2026-11-30", "2026-12-28", null, 15050000, null, "billed", "請求書照合済・12/28振込予約");
  insertCf.run("cf_out_02", orgId, "PAY-2026-0002", "outflow", "prj_01", "vnd_02", "po_02", null, "株式会社サンライズ基礎工業", "柏の葉店 基礎・土間 残金支払", "外注工事費", "月末締め翌月末払い", "2026-11-30", "2026-12-28", null, 3250000, null, "billed", "検収済");
  insertCf.run("cf_out_03", orgId, "PAY-2026-0003", "outflow", "prj_01", "vnd_07", "po_04", null, "株式会社関東外装システム", "柏の葉店 屋根・外壁ALC 出来高支払", "外注工事費", "月末締め翌月末払い", "2026-12-31", "2027-01-31", null, 11200000, null, "planned", "1月末支払予定");
  insertCf.run("cf_out_04", orgId, "PAY-2026-0004", "outflow", "prj_01", "vnd_05", "po_05", null, "明和電設株式会社", "柏の葉店 電気設備・照明 支払", "外注工事費", "月末締め翌月末払い", "2027-01-31", "2027-02-28", null, 8950000, null, "planned", "2月末支払予定");
  insertCf.run("cf_out_05", orgId, "PAY-2026-0005", "outflow", "prj_02", "vnd_02", "po_07", null, "株式会社サンライズ基礎工業", "流山おおたかの森店 基礎コンクリート支払", "外注工事費", "月末締め翌月末払い", "2026-12-31", "2027-01-31", null, 9100000, null, "planned", "12月末締め");
  insertCf.run("cf_out_06", orgId, "PAY-2026-0006", "outflow", "prj_02", "vnd_01", "po_08", null, "株式会社東葛鉄工所", "流山おおたかの森店 S造2F鉄骨 支払", "外注工事費", "月末締め翌月末払い（現金100%）", "2027-01-31", "2027-02-28", null, 15600000, null, "planned", "建方完了後支払");
  insertCf.run("cf_out_07", orgId, "PAY-2026-0007", "outflow", "prj_03", "vnd_03", "po_10", null, "株式会社ケイ・インテリア", "南青山LUMINA 内装造作・塗装 出来高支払", "外注工事費", "20日締め翌月末払い", "2026-12-20", "2027-01-31", null, 9650000, null, "billed", "20日締め請求受領済");
  insertCf.run("cf_out_08", orgId, "PAY-2026-0008", "outflow", "prj_03", "vnd_08", "po_11", null, "有限会社クラフト建装", "南青山LUMINA フロント建具・什器支払", "外注工事費", "月末締め翌月末払い", "2026-12-31", "2027-01-31", null, 5150000, null, "planned", "取付完了検収済");
  insertCf.run("cf_out_09", orgId, "PAY-2026-0009", "outflow", "prj_03", "vnd_05", "po_12", null, "明和電設株式会社", "南青山LUMINA 店舗照明・電気支払", "外注工事費", "月末締め翌月末払い", "2027-01-31", "2027-02-28", null, 4050000, null, "planned", "1月検収予定");
  insertCf.run("cf_out_10", orgId, "PAY-2026-0010", "outflow", "prj_03", "vnd_06", "po_13", null, "株式会社アクア設備エンジニアリング", "南青山LUMINA 給排水・空調改修支払", "外注工事費", "月末締め翌々月10日払い", "2027-01-31", "2027-03-10", null, 2950000, null, "planned", "翌々月10日サイト");
  insertCf.run("cf_out_11", orgId, "PAY-2026-0011", "outflow", "prj_04", "vnd_03", null, null, "株式会社ケイ・インテリア", "つくばクリニック 内装仕上見込支払", "外注工事費", "20日締め翌月末払い", "2027-03-20", "2027-04-30", null, 13000000, null, "planned", "見込計上");

  // --- Change Orders (追加変更工事 9段階ステータス管理) ---
  const insertCo = db.prepare(`
    INSERT INTO change_orders (
      id, organization_id, change_number, project_id, trade_category_id, vendor_id,
      title, reason, source_channel, status,
      estimated_sales_amount, approved_sales_amount, estimated_cost_amount,
      occurred_date, approved_date, budget_synced, invoice_synced, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertCo.run(
    "co_01", orgId, "CO-2026-001", "prj_03", "tr_12", "vnd_06",
    "既存排水縦管の腐食に伴う全面更新工事",
    "既存解体後に排水縦管の腐食・漏水跡を確認。放置すると店舗開業後漏水リスク大。",
    "現場確認・緊急協議", "quoted",
    980000, null, 700000,
    "2026-12-10", null, 0, 0,
    "施主・中村様へ12/20見積書提出済。承認取得次第、予算・請負額へ反映予定。"
  );
  insertCo.run(
    "co_02", orgId, "CO-2026-002", "prj_01", "tr_14", "vnd_02",
    "駐車場入口の自立ポールサイン基礎増設および電気配管追加",
    "施主開発部より視認性向上のため自立看板1基追加の要望あり。",
    "定例打合せ", "client_approved",
    1650000, 1600000, 1180000,
    "2026-12-02", "2026-12-16", 1, 0,
    "¥1,600,000で施主承認済。1月上旬施工予定。竣工時一括請求。"
  );
  insertCo.run(
    "co_03", orgId, "CO-2026-003", "prj_01", "tr_11", "vnd_05",
    "バックヤード冷蔵什器用 専用200V電源回路 3系統増設",
    "店舗運営側の什器レイアウト変更に伴う電源増設。",
    "施主メール要望", "work_done",
    480000, 480000, 340000,
    "2026-11-25", "2026-12-03", 1, 0,
    "施工完了済！未請求状態のため早期に請求書発行が必要。"
  );
  insertCo.run(
    "co_04", orgId, "CO-2026-004", "prj_02", "tr_13", "vnd_06",
    "ベーカリー厨房 オーブン排気フード・防火ダンパー仕様変更",
    "導入オーブン機種変更に伴う排気風量アップ対応。",
    "設計変更", "rfq_sent",
    1250000, null, 920000,
    "2026-12-18", null, 0, 0,
    "アクア設備へ12/19に見積依頼済（回答期限12/25）。"
  );
  insertCo.run(
    "co_05", orgId, "CO-2026-005", "prj_03", "tr_11", "vnd_05",
    "エントランス調光スポットライト 6灯追加およびダクトレール延長",
    "オーナー現地確認時の演出照度アップ要望。",
    "現場打合せ（AI議事録候補）", "occurred",
    420000, null, 290000,
    "2026-12-21", null, 0, 0,
    "器具納期確認後に見積提出予定。"
  );
}
