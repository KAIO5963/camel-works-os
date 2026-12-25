import type { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import { subtractDays } from "./types";

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export const DEFAULT_TRADES = [
  { id: "tr_01", code: "01", name: "仮設工事", sort: 1, rfq: 45, quote: 30, decision: 25, order: 21, meeting: 7, final: 1 },
  { id: "tr_02", code: "02", name: "土工・地業工事", sort: 2, rfq: 45, quote: 30, decision: 25, order: 21, meeting: 7, final: 1 },
  { id: "tr_03", code: "03", name: "基礎・コンクリート工事", sort: 3, rfq: 45, quote: 30, decision: 25, order: 21, meeting: 7, final: 1 },
  { id: "tr_04", code: "04", name: "鉄骨工事", sort: 4, rfq: 60, quote: 45, decision: 35, order: 30, meeting: 10, final: 2 },
  { id: "tr_05", code: "05", name: "屋根・外壁工事", sort: 5, rfq: 50, quote: 35, decision: 28, order: 21, meeting: 7, final: 1 },
  { id: "tr_06", code: "06", name: "金属・建具工事", sort: 6, rfq: 50, quote: 35, decision: 28, order: 24, meeting: 7, final: 1 },
  { id: "tr_07", code: "07", name: "防水・シーリング工事", sort: 7, rfq: 40, quote: 28, decision: 22, order: 18, meeting: 7, final: 1 },
  { id: "tr_08", code: "08", name: "内装仕上工事（LGS・PB・床）", sort: 8, rfq: 45, quote: 30, decision: 25, order: 21, meeting: 7, final: 1 },
  { id: "tr_09", code: "09", name: "塗装工事", sort: 9, rfq: 35, quote: 25, decision: 20, order: 14, meeting: 7, final: 1 },
  { id: "tr_10", code: "10", name: "タイル・左官工事", sort: 10, rfq: 40, quote: 28, decision: 22, order: 18, meeting: 7, final: 1 },
  { id: "tr_11", code: "11", name: "電気設備工事", sort: 11, rfq: 45, quote: 30, decision: 25, order: 21, meeting: 7, final: 1 },
  { id: "tr_12", code: "12", name: "給排水衛生設備工事", sort: 12, rfq: 45, quote: 30, decision: 25, order: 21, meeting: 7, final: 1 },
  { id: "tr_13", code: "13", name: "空調・換気設備工事", sort: 13, rfq: 50, quote: 35, decision: 28, order: 21, meeting: 7, final: 1 },
  { id: "tr_14", code: "14", name: "外構・サイン工事", sort: 14, rfq: 40, quote: 28, decision: 22, order: 18, meeting: 7, final: 1 },
];

export function seedInitialData(db: DatabaseSync) {
  const orgId = "org_camel";
  const pwHash = hashSeedPassword("camel2026");

  db.prepare(
    `INSERT INTO organizations (id, name, tax_mode_default) VALUES (?, ?, ?)`
  ).run(orgId, "キャメルワークス株式会社", "excl");

  const insertUser = db.prepare(
    `INSERT INTO users (id, organization_id, email, name, title, role, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  insertUser.run("usr_admin", orgId, "admin@camelworks.jp", "佐藤 健一", "代表取締役 / 統括現場所長", "admin", pwHash);
  insertUser.run("usr_manager", orgId, "manager@camelworks.jp", "高橋 翔太", "現場監督（S造・店舗担当）", "manager", pwHash);
  insertUser.run("usr_staff", orgId, "staff@camelworks.jp", "鈴木 美咲", "施工事務・経理担当", "staff", pwHash);

  const insertTrade = db.prepare(`
    INSERT INTO trade_categories (
      id, organization_id, code, name, sort_order,
      rfq_days_before, quote_due_days_before, decision_days_before,
      order_due_days_before, pre_meeting_days_before, final_check_days_before
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const t of DEFAULT_TRADES) {
    insertTrade.run(orgId === "org_camel" ? t.id : t.id, orgId, t.code, t.name, t.sort, t.rfq, t.quote, t.decision, t.order, t.meeting, t.final);
  }

  // Projects (realistic S造店舗新築 + 改修工事 around Dec 2026)
  const insertProject = db.prepare(`
    INSERT INTO projects (
      id, organization_id, project_code, name, address, client_name, client_contact,
      designer_name, construction_type, status, start_date, end_date,
      contract_amount, manager_user_id, progress_rate, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertProject.run(
    "prj_01", orgId, "CW-2026-001",
    "クスリのアオバ 柏の葉店 新築工事",
    "千葉県柏市若柴178-4",
    "株式会社アオバドラッグ開発部",
    "田中 誠（04-7100-2211）",
    "一級建築士事務所 アーキライン設計",
    "S造店舗新築", "in_progress", "2026-10-01", "2027-02-28",
    98000000, "usr_manager", 62,
    "S造平屋建 920㎡。鉄骨建方完了・外壁ALC施工中。2月末引き渡し厳守。"
  );
  insertProject.run(
    "prj_02", orgId, "CW-2026-002",
    "ブランジェリー森の丘 流山おおたかの森店 新築工事",
    "千葉県流山市おおたかの森西1-12-8",
    "株式会社モリノオカ・フーズ",
    "渡辺 玲子（04-7155-8900）",
    "スタジオK建築設計事務所",
    "S造店舗新築", "in_progress", "2026-11-15", "2027-03-31",
    64500000, "usr_manager", 34,
    "S造2階建 店舗兼厨房。基礎配筋検査完了。1月中旬に鉄骨建方予定。"
  );
  insertProject.run(
    "prj_03", orgId, "CW-2026-003",
    "南青山セレクトショップ LUMINA 内装全面改修工事",
    "東京都港区南青山5-9-14 1F",
    "株式会社ルミナリテール",
    "中村 陽介（03-5411-3302）",
    "デザインオフィス N+1",
    "店舗内装改修", "in_progress", "2026-11-01", "2027-01-20",
    28400000, "usr_admin", 78,
    "既存解体後の配管腐食により一部追加工事発生。照明器具の納期管理要注意。"
  );
  insertProject.run(
    "prj_04", orgId, "CW-2026-004",
    "つくば駅前メディカルクリニック テナント改修工事",
    "茨城県つくば市吾妻1-6-1 3F",
    "医療法人社団 蒼穹会",
    "小林 院長（029-855-1204）",
    "メディカル空間設計株式会社",
    "店舗内装改修", "contracted", "2027-01-15", "2027-04-15",
    42000000, "usr_manager", 10,
    "1月着工予定。現在、電気・空調・内装の相見積回収中。ビル管理会社との工事申請書提出が必要。"
  );

  // Vendors (8 subcontractors with realistic construction details)
  const insertVendor = db.prepare(`
    INSERT INTO vendors (
      id, organization_id, company_name, contact_name, phone, email,
      trades_json, service_area, payment_terms, invoice_number,
      license_info, quality_rating, speed_rating, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertVendor.run(
    "vnd_01", orgId, "株式会社東葛鉄工所", "山本 剛", "04-7122-4410", "yamamoto@tokatsu-steel.co.jp",
    JSON.stringify(["鉄骨工事", "金属・建具工事"]), "千葉・茨城・埼玉・東京", "月末締め翌月末払い（現金100%）",
    "T1040001055211", "千葉県知事許可（般-5）第42188号（鋼構造物） / Mグレード工場", 5, 4,
    "S造店舗の鉄骨製作精度が非常に高い。納期相談も柔軟。"
  );
  insertVendor.run(
    "vnd_02", orgId, "株式会社サンライズ基礎工業", "伊藤 隆司", "04-7188-9021", "ito@sunrise-kiso.co.jp",
    JSON.stringify(["土工・地業工事", "基礎・コンクリート工事", "外構・サイン工事"]), "千葉・茨城", "月末締め翌月末払い",
    "T3040001089312", "千葉県知事許可（般-6）第50112号（土木・とび土工）", 4, 5,
    "基礎・土間のレベル精度良好。急な重機手配にも対応可。"
  );
  insertVendor.run(
    "vnd_03", orgId, "株式会社ケイ・インテリア", "斉藤 健太", "03-5620-7714", "saito@k-interior.jp",
    JSON.stringify(["内装仕上工事（LGS・PB・床）", "塗装工事"]), "一都三県", "20日締め翌月末払い",
    "T5010601033901", "東京都知事許可（般-5）第145809号（内装仕上）", 5, 5,
    "商業施設・ドラッグストアの内装実績豊富。LGS〜クロス・長尺シートまで一括施工可能。"
  );
  insertVendor.run(
    "vnd_04", orgId, "有限会社柏内装サービス", "松本 浩", "04-7166-2031", "matsumoto@kashiwa-naiso.co.jp",
    JSON.stringify(["内装仕上工事（LGS・PB・床）", "タイル・左官工事"]), "千葉・茨城・埼玉", "月末締め翌月末払い",
    "T7040002011890", "千葉県知事許可（般-4）第38910号（内装仕上）", 4, 4,
    "地元密着で単価競争力が高い。相見積の有力候補。"
  );
  insertVendor.run(
    "vnd_05", orgId, "明和電設株式会社", "木村 正樹", "04-7144-8820", "kimura@meiwa-densetsu.co.jp",
    JSON.stringify(["電気設備工事", "空調・換気設備工事"]), "千葉・東京・茨城", "月末締め翌月末払い",
    "T2040001044720", "千葉県知事許可（特-6）第29011号（電気・管）", 5, 4,
    "キュービクル・高圧受電・店舗照明まで一貫対応。図面チェックが丁寧。"
  );
  insertVendor.run(
    "vnd_06", orgId, "株式会社アクア設備エンジニアリング", "藤田 誠一", "03-3690-5518", "fujita@aqua-setsubi.jp",
    JSON.stringify(["給排水衛生設備工事", "空調・換気設備工事"]), "一都三県・茨城", "月末締め翌々月10日払い",
    "T8011801022419", "東京都知事許可（般-5）第133402号（管工事業） / 指定給水装置工事事業者", 4, 4,
    "飲食・クリニックの給排水・グリストラップ施工に強い。"
  );
  insertVendor.run(
    "vnd_07", orgId, "株式会社関東外装システム", "岡田 哲也", "048-952-3319", "okada@kanto-gaiso.co.jp",
    JSON.stringify(["屋根・外壁工事", "防水・シーリング工事", "仮設工事"]), "一都三県・茨城", "月末締め翌月末払い",
    "T9030001066510", "埼玉県知事許可（般-5）第67120号（屋根・板金・防水）", 4, 5,
    "折板屋根・ALC・金属サイディングの施工スピードが速い。"
  );
  insertVendor.run(
    "vnd_08", orgId, "有限会社クラフト建装", "井上 達也", "03-6412-1190", "inoue@craft-kenso.jp",
    JSON.stringify(["金属・建具工事", "内装仕上工事（LGS・PB・床）", "塗装工事"]), "東京・神奈川・千葉", "月末締め翌月末払い",
    "T6011002099412", "東京都知事許可（般-6）第152014号（建具・内装仕上）", 5, 3,
    "意匠性の高い店舗・造作建具に強み。繁忙期は早めの発注が必要。"
  );

  // Budget items
  const insertBudget = db.prepare(`
    INSERT INTO budget_items (
      id, organization_id, project_id, trade_category_id, item_name,
      contract_allocation, initial_budget, revised_budget, estimated_unordered,
      billed_amount, paid_amount, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Project 1: クスリのアオバ 柏の葉店 (Contract 98,000,000)
  insertBudget.run("bdg_101", orgId, "prj_01", "tr_01", "外部足場・仮囲い・仮設電気水道", 4200000, 3400000, 3400000, 0, 3300000, 3300000, "完了済");
  insertBudget.run("bdg_102", orgId, "prj_01", "tr_03", "基礎・土間コンクリート一式", 15800000, 12600000, 12800000, 0, 12750000, 9500000, "残土処分増量で+20万");
  insertBudget.run("bdg_103", orgId, "prj_01", "tr_04", "S造鉄骨製作・建方一式", 26500000, 21800000, 21800000, 0, 21500000, 15000000, "建方・本締め完了");
  insertBudget.run("bdg_104", orgId, "prj_01", "tr_05", "折板屋根・外壁ALCパネル一式", 14500000, 11800000, 11800000, 400000, 5800000, 0, "外壁シーリング残あり");
  insertBudget.run("bdg_105", orgId, "prj_01", "tr_08", "店舗内装仕上（LGS・PB・長尺シート）", 12800000, 10200000, 10200000, 10100000, 0, 0, "相見積比較中・年内発注予定");
  insertBudget.run("bdg_106", orgId, "prj_01", "tr_11", "電気設備・LED照明・キュービクル", 11200000, 9100000, 9100000, 0, 4200000, 0, "先行配線中");
  insertBudget.run("bdg_107", orgId, "prj_01", "tr_12", "給排水衛生・空調換気設備一式", 8200000, 6600000, 6600000, 6500000, 0, 0, "承認待ち発注あり");
  insertBudget.run("bdg_108", orgId, "prj_01", "tr_14", "駐車場アスファルト舗装・外構", 4800000, 3900000, 3900000, 3900000, 0, 0, "1月下旬着工予定");

  // Project 2: ブランジェリー森の丘 (Contract 64,500,000)
  insertBudget.run("bdg_201", orgId, "prj_02", "tr_03", "基礎・地中梁コンクリート一式", 11500000, 9200000, 9200000, 0, 4600000, 0, "打設完了");
  insertBudget.run("bdg_202", orgId, "prj_02", "tr_04", "S造2F鉄骨製作・建方一式", 19500000, 15800000, 15800000, 0, 7900000, 0, "工場製作中・製品検査1/8");
  insertBudget.run("bdg_203", orgId, "prj_02", "tr_05", "屋根・窯業系サイディング外壁", 10200000, 8200000, 8200000, 8100000, 0, 0, "見積回答済・発注準備");
  insertBudget.run("bdg_204", orgId, "prj_02", "tr_08", "店舗・厨房内装仕上一式", 11800000, 9400000, 9400000, 9400000, 0, 0, "2月着工予定");
  insertBudget.run("bdg_205", orgId, "prj_02", "tr_11", "電気・厨房動力・給排水設備", 11500000, 9200000, 9200000, 9000000, 0, 0, "見積依頼中");

  // Project 3: 南青山セレクトショップ LUMINA (Contract 28,400,000) -> Intentional overrun on plumbing!
  insertBudget.run("bdg_301", orgId, "prj_03", "tr_08", "内装造作・床左官・塗装一式", 12600000, 9800000, 9800000, 0, 7200000, 4800000, "仕上工程");
  insertBudget.run("bdg_302", orgId, "prj_03", "tr_06", "フロントスチール建具・特注什器", 6800000, 5200000, 5200000, 0, 5150000, 0, "取付完了");
  insertBudget.run("bdg_303", orgId, "prj_03", "tr_11", "店舗照明・分電盤改修一式", 5400000, 4200000, 4200000, 350000, 2000000, 0, "特注スポット追加工事あり");
  insertBudget.run("bdg_304", orgId, "prj_03", "tr_12", "給排水配管切替・空調改修", 3600000, 2700000, 2700000, 450000, 2950000, 0, "既存配管腐食により予算超過・施主へ追加見積提出要");

  // Project 4: つくば駅前メディカルクリニック (Contract 42,000,000)
  insertBudget.run("bdg_401", orgId, "prj_04", "tr_08", "間仕切LGS・遮音PB・医療用床材", 16800000, 13400000, 13400000, 13400000, 0, 0, "相見積依頼中");
  insertBudget.run("bdg_402", orgId, "prj_04", "tr_11", "医療用電気・弱電・ナースコール配線", 11200000, 8900000, 8900000, 8900000, 0, 0, "見積依頼中");
  insertBudget.run("bdg_403", orgId, "prj_04", "tr_12", "給排水・医療ガス・換気空調設備", 14000000, 11200000, 11200000, 11200000, 0, 0, "見積依頼前");

  // RFQs (with reverse-calculated dates from work_start_date)
  const insertRfq = db.prepare(`
    INSERT INTO rfqs (
      id, organization_id, project_id, trade_category_id, vendor_id, title,
      work_start_date, rfq_due_date, quote_due_date, decision_due_date,
      order_due_date, pre_meeting_date, final_check_date,
      quoted_amount, status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const addRfq = (
    id: string,
    projectId: string,
    tradeId: string,
    vendorId: string,
    title: string,
    workStart: string,
    quotedAmount: number | null,
    status: string,
    notes: string
  ) => {
    const tr = DEFAULT_TRADES.find((t) => t.id === tradeId) ?? DEFAULT_TRADES[0];
    insertRfq.run(
      id, orgId, projectId, tradeId, vendorId, title, workStart,
      subtractDays(workStart, tr.rfq),
      subtractDays(workStart, tr.quote),
      subtractDays(workStart, tr.decision),
      subtractDays(workStart, tr.order),
      subtractDays(workStart, tr.meeting),
      subtractDays(workStart, tr.final),
      quotedAmount, status, notes
    );
  };

  // Competing quotes for Project 1 内装仕上 (相見積比較デモに最適!)
  addRfq("rfq_01", "prj_01", "tr_08", "vnd_03", "柏の葉店 内装仕上工事（LGS・PB・長尺シート）", "2027-01-12", 9950000, "quoted", "工期短縮提案あり。長尺シート端材処分費込み。");
  addRfq("rfq_02", "prj_01", "tr_08", "vnd_04", "柏の葉店 内装仕上工事（LGS・PB・長尺シート）", "2027-01-12", 9680000, "quoted", "最安値。ただし夜間作業割増は別途協議。");
  addRfq("rfq_03", "prj_01", "tr_08", "vnd_08", "柏の葉店 内装仕上工事（LGS・PB・長尺シート）", "2027-01-12", 10450000, "quoted", "造作カウンター含む提案だが予算超過。");

  // Competing quotes for Project 2 屋根・外壁
  addRfq("rfq_04", "prj_02", "tr_05", "vnd_07", "流山おおたかの森店 屋根・外壁工事一式", "2027-01-25", 7980000, "selected", "納期・単価ともに最良のため採用決定。");
  // Project 4 未回収見積 & 依頼前 (alerts!)
  addRfq("rfq_05", "prj_04", "tr_08", "vnd_03", "つくばクリニック 内装LGS・遮音PB・床仕上", "2027-01-20", null, "requested", "回答期限迫る。12/23午前中に電話フォロー要。");
  addRfq("rfq_06", "prj_04", "tr_08", "vnd_04", "つくばクリニック 内装LGS・遮音PB・床仕上", "2027-01-20", 12900000, "quoted", "遮音シート仕様で回答受領。");
  addRfq("rfq_07", "prj_04", "tr_11", "vnd_05", "つくばクリニック 電気・弱電設備一式", "2027-01-18", null, "requested", "図面質疑回答済。見積回収待ち。");
  addRfq("rfq_08", "prj_04", "tr_12", "vnd_06", "つくばクリニック 給排水・空調設備一式", "2027-01-22", null, "not_requested", "設備図面最終版確定次第すぐに依頼書送付。");

  // Purchase Orders (approved orders auto-feed into budget_items!)
  const insertOrder = db.prepare(`
    INSERT INTO purchase_orders (
      id, organization_id, order_number, project_id, budget_item_id, trade_category_id,
      vendor_id, rfq_id, title, order_amount, order_date, delivery_date, payment_terms,
      approval_status, approved_by_user_id, approved_at, ack_received, ack_received_date,
      work_status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertOrder.run("po_01", orgId, "PO-2026-0001", "prj_01", "bdg_101", "tr_01", "vnd_07", null, "柏の葉店 外部足場・仮囲い工事", 3300000, "2026-09-15", "2027-02-15", "月末締め翌月末払い", "approved", "usr_admin", "2026-09-15 14:20:00", 1, "2026-09-18", "completed", "足場解体2月中旬予定");
  insertOrder.run("po_02", orgId, "PO-2026-0002", "prj_01", "bdg_102", "tr_03", "vnd_02", null, "柏の葉店 基礎・土間コンクリート工事", 12750000, "2026-09-20", "2026-11-20", "月末締め翌月末払い", "approved", "usr_admin", "2026-09-20 11:05:00", 1, "2026-09-24", "inspected", "土間金鏝仕上検収完了");
  insertOrder.run("po_03", orgId, "PO-2026-0003", "prj_01", "bdg_103", "tr_04", "vnd_01", null, "柏の葉店 S造鉄骨製作・建方工事", 21500000, "2026-09-05", "2026-12-10", "月末締め翌月末払い（現金100%）", "approved", "usr_admin", "2026-09-05 16:40:00", 1, "2026-09-09", "completed", "ボルト本締め・超音波検査合格");
  insertOrder.run("po_04", orgId, "PO-2026-0004", "prj_01", "bdg_104", "tr_05", "vnd_07", null, "柏の葉店 折板屋根・外壁ALC工事", 11200000, "2026-11-10", "2027-01-10", "月末締め翌月末払い", "approved", "usr_admin", "2026-11-10 10:15:00", 0, null, "in_progress", "注文請書未回収・要督促");
  insertOrder.run("po_05", orgId, "PO-2026-0005", "prj_01", "bdg_106", "tr_11", "vnd_05", null, "柏の葉店 電気設備・照明工事", 8950000, "2026-11-22", "2027-02-20", "月末締め翌月末払い", "approved", "usr_admin", "2026-11-22 09:30:00", 1, "2026-11-27", "in_progress", "キュービクル1/18搬入予定");
  // Pending approval order!
  insertOrder.run("po_06", orgId, "PO-2026-0006", "prj_01", "bdg_107", "tr_12", "vnd_06", null, "柏の葉店 給排水・空調換気設備工事", 6480000, "2026-12-21", "2027-02-20", "月末締め翌々月10日払い", "pending", null, null, 0, null, "ordered", "代表承認待ち。予算内（660万に対し648万）。");

  // Project 2 Orders
  insertOrder.run("po_07", orgId, "PO-2026-0007", "prj_02", "bdg_201", "tr_03", "vnd_02", null, "流山おおたかの森店 基礎コンクリート工事", 9100000, "2026-11-01", "2026-12-25", "月末締め翌月末払い", "approved", "usr_admin", "2026-11-01 13:10:00", 1, "2026-11-05", "in_progress", "養生中");
  insertOrder.run("po_08", orgId, "PO-2026-0008", "prj_02", "bdg_202", "tr_04", "vnd_01", null, "流山おおたかの森店 S造2F鉄骨工事", 15600000, "2026-10-25", "2027-01-20", "月末締め翌月末払い（現金100%）", "approved", "usr_admin", "2026-10-25 17:00:00", 0, null, "in_progress", "工場製作中・請書未回収");
  insertOrder.run("po_09", orgId, "PO-2026-0009", "prj_02", "bdg_203", "tr_05", "vnd_07", "rfq_04", "流山おおたかの森店 屋根・外壁工事", 7980000, "2026-12-22", "2027-02-25", "月末締め翌月末払い", "pending", null, null, 0, null, "ordered", "相見積採用から自動転記。代表承認待ち。");

  // Project 3 Orders (bdg_304 exceeds revised_budget 2,700,000 -> ordered 2,950,000 + unordered 450,000 = 3,400,000 -> +700,000 overrun!)
  insertOrder.run("po_10", orgId, "PO-2026-0010", "prj_03", "bdg_301", "tr_08", "vnd_03", null, "南青山LUMINA 内装造作・塗装工事", 9650000, "2026-10-20", "2027-01-15", "20日締め翌月末払い", "approved", "usr_admin", "2026-10-20 15:00:00", 1, "2026-10-23", "in_progress", "順調に進行中");
  insertOrder.run("po_11", orgId, "PO-2026-0011", "prj_03", "bdg_302", "tr_06", "vnd_08", null, "南青山LUMINA フロントスチール建具・什器", 5150000, "2026-10-22", "2027-01-10", "月末締め翌月末払い", "approved", "usr_admin", "2026-10-22 10:30:00", 1, "2026-10-28", "completed", "建具取付・調整完了");
  insertOrder.run("po_12", orgId, "PO-2026-0012", "prj_03", "bdg_303", "tr_11", "vnd_05", null, "南青山LUMINA 店舗照明・電気改修", 4050000, "2026-10-28", "2027-01-16", "月末締め翌月末払い", "approved", "usr_admin", "2026-10-28 11:45:00", 1, "2026-11-02", "in_progress", "スポットライト器具入荷待ち");
  insertOrder.run("po_13", orgId, "PO-2026-0013", "prj_03", "bdg_304", "tr_12", "vnd_06", null, "南青山LUMINA 給排水切替・空調改修（既存配管更新含む）", 2950000, "2026-11-05", "2027-01-12", "月末締め翌々月10日払い", "approved", "usr_admin", "2026-11-05 16:00:00", 1, "2026-11-09", "in_progress", "腐食配管更新で当初より25万増・施主追加請求手配要");

  // Tasks (including overdue, today 2026-12-22, and upcoming)
  const insertTask = db.prepare(`
    INSERT INTO tasks (
      id, organization_id, project_id, assignee_user_id, title,
      category, priority, status, due_date, source_type, source_id, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertTask.run("tsk_01", orgId, "prj_01", "usr_manager", "外壁ALC注文請書の回収督促（関東外装システム）", "発注管理", "high", "todo", "2026-12-19", "order", "po_04", "岡田様へ電話およびメール再送");
  insertTask.run("tsk_02", orgId, "prj_03", "usr_admin", "南青山LUMINA 既存配管腐食の追加変更見積を施主へ提出", "原価・追加変更", "high", "in_progress", "2026-12-21", "manual", null, "予算超過70万円分を正式追加請求へ");
  insertTask.run("tsk_03", orgId, "prj_01", "usr_manager", "柏の葉店 内装仕上の相見積比較・業者決定", "見積依頼", "high", "in_progress", "2026-12-22", "rfq", "rfq_01", "ケイ・インテリア vs 柏内装サービス（27万円差・夜間作業条件確認）");
  insertTask.run("tsk_04", orgId, "prj_01", "usr_admin", "柏の葉店 給排水・空調設備の発注承認（PO-2026-0006）", "発注承認", "high", "todo", "2026-12-22", "order", "po_06", "¥6,480,000（予算内）");
  insertTask.run("tsk_05", orgId, "prj_02", "usr_manager", "流山おおたかの森店 鉄骨工場製品検査の日程調整", "品質管理", "medium", "todo", "2026-12-22", "manual", null, "東葛鉄工所 山本様・設計監理者と1/8で調整");
  insertTask.run("tsk_06", orgId, "prj_04", "usr_manager", "つくばクリニック 電気・内装の未回収見積フォロー", "見積依頼", "high", "todo", "2026-12-23", "rfq", "rfq_05", "ケイ・インテリア・明和電設へ回答確認");
  insertTask.run("tsk_07", orgId, "prj_04", "usr_staff", "つくばクリニック ビル管理会社へ工事申請書・工程表提出", "書類手続", "medium", "todo", "2026-12-25", "manual", null, "作業員名簿・保険証写し添付");
  insertTask.run("tsk_08", orgId, "prj_02", "usr_admin", "流山おおたかの森店 屋根・外壁の発注承認（PO-2026-0009）", "発注承認", "medium", "todo", "2026-12-24", "order", "po_09", "¥7,980,000");
  insertTask.run("tsk_09", orgId, "prj_01", "usr_manager", "柏の葉店 鉄骨建方・超音波探傷検査報告書チェック", "品質管理", "medium", "done", "2026-12-15", "manual", null, "全箇所合格確認済・施主共有済");
  insertTask.run("tsk_10", orgId, "prj_03", "usr_staff", "南青山LUMINA フロント建具の請求書照合", "経理・支払", "low", "done", "2026-12-18", "order", "po_11", "発注額¥5,150,000と一致確認済");

  // Initial Audit Logs
  const insertLog = db.prepare(`
    INSERT INTO audit_logs (id, organization_id, user_id, user_name, action, entity_type, entity_id, summary, diff_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertLog.run("log_01", orgId, "usr_admin", "佐藤 健一", "CREATE", "project", "prj_01", "案件「CW-2026-001 クスリのアオバ 柏の葉店 新築工事」を登録（S造店舗新築テンプレート適用）", null, "2026-10-01 09:00:00");
  insertLog.run("log_02", orgId, "usr_admin", "佐藤 健一", "APPROVE", "purchase_order", "po_05", "発注書 PO-2026-0005（明和電設 ¥8,950,000）を承認し実行予算へ自動計上", null, "2026-11-22 09:30:00");
  insertLog.run("log_03", orgId, "usr_manager", "高橋 翔太", "CREATE", "purchase_order", "po_06", "発注書 PO-2026-0006（アクア設備 ¥6,480,000）を作成し承認申請", null, "2026-12-21 15:40:00");
  insertLog.run("log_04", orgId, "usr_manager", "高橋 翔太", "CREATE", "purchase_order", "po_09", "見積採用（rfq_04）から発注書 PO-2026-0009（関東外装 ¥7,980,000）を自動転記・承認申請", null, "2026-12-22 08:15:00");
}
