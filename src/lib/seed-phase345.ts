import type { DatabaseSync } from "node:sqlite";

function makePhotoSvgDataUrl(
  bg: string,
  accent: string,
  projectLabel: string,
  tradeLabel: string,
  location: string,
  phaseLabel: string,
  dateStr: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg}"/>
        <stop offset="100%" stop-color="${accent}"/>
      </linearGradient>
    </defs>
    <rect width="640" height="420" fill="url(#g)"/>
    <g opacity="0.16" stroke="#ffffff" stroke-width="2" fill="none">
      <line x1="0" y1="300" x2="640" y2="300"/>
      <rect x="60" y="90" width="520" height="210"/>
      <line x1="190" y1="90" x2="190" y2="300"/>
      <line x1="320" y1="90" x2="320" y2="300"/>
      <line x1="450" y1="90" x2="450" y2="300"/>
      <line x1="60" y1="195" x2="580" y2="195"/>
    </g>
    <rect x="24" y="24" width="136" height="32" rx="6" fill="#0F2540" opacity="0.88"/>
    <text x="92" y="45" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#ffffff">${phaseLabel}</text>
    <rect x="24" y="286" width="330" height="110" rx="4" fill="#14532d" stroke="#ffffff" stroke-width="3"/>
    <line x1="24" y1="316" x2="354" y2="316" stroke="#ffffff" stroke-width="1.5"/>
    <line x1="24" y1="344" x2="354" y2="344" stroke="#ffffff" stroke-width="1"/>
    <line x1="24" y1="370" x2="354" y2="370" stroke="#ffffff" stroke-width="1"/>
    <text x="36" y="306" font-family="sans-serif" font-size="13" font-weight="bold" fill="#ffffff">${projectLabel}</text>
    <text x="36" y="335" font-family="sans-serif" font-size="12" fill="#e2e8f0">工種: ${tradeLabel}</text>
    <text x="36" y="362" font-family="sans-serif" font-size="12" fill="#e2e8f0">箇所: ${location}</text>
    <text x="36" y="388" font-family="sans-serif" font-size="11" fill="#bbf7d0">撮影日: ${dateStr} ／ キャメルワークス(株)</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function seedPhase345Data(db: DatabaseSync) {
  const orgId = "org_camel";

  // 1. Japanese Holidays (2026-12 ~ 2027-05)
  const insertHoliday = db.prepare(
    `INSERT OR IGNORE INTO holidays (id, organization_id, holiday_date, name) VALUES (?, ?, ?, ?)`
  );
  const holidays = [
    ["hol_01", "2026-12-29", "年末年始休工"],
    ["hol_02", "2026-12-30", "年末年始休工"],
    ["hol_03", "2026-12-31", "年末年始休工"],
    ["hol_04", "2027-01-01", "元日"],
    ["hol_05", "2027-01-02", "年末年始休工"],
    ["hol_06", "2027-01-03", "年末年始休工"],
    ["hol_07", "2027-01-11", "成人の日"],
    ["hol_08", "2027-02-11", "建国記念の日"],
    ["hol_09", "2027-02-23", "天皇誕生日"],
    ["hol_10", "2027-03-21", "春分の日"],
    ["hol_11", "2027-04-29", "昭和の日"],
    ["hol_12", "2027-05-03", "憲法記念日"],
    ["hol_13", "2027-05-04", "みどりの日"],
    ["hol_14", "2027-05-05", "こどもの日"],
  ];
  for (const [id, dt, nm] of holidays) {
    insertHoliday.run(id, orgId, dt, nm);
  }

  // 2. Schedule Items (Gantt Chart with Dependencies & Man-days)
  const insertSched = db.prepare(`
    INSERT INTO schedule_items (
      id, organization_id, project_id, trade_category_id, vendor_id,
      title, start_date, end_date, duration_days, progress_rate,
      man_days, predecessor_id, sort_order, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Project 1: クスリのアオバ 柏の葉店 新築工事 (2026-10-01 ~ 2027-02-28)
  insertSched.run("sch_101", orgId, "prj_01", "tr_01", "vnd_07", "仮囲い・仮設電気水道・墨出し", "2026-10-01", "2026-10-12", 12, 100, 18, null, 1, "完了済");
  insertSched.run("sch_102", orgId, "prj_01", "tr_03", "vnd_02", "掘削・基礎配筋・基礎コンクリート打設", "2026-10-13", "2026-11-18", 37, 100, 95, "sch_101", 2, "配筋検査・強度試験合格");
  insertSched.run("sch_103", orgId, "prj_01", "tr_04", "vnd_01", "S造鉄骨建方・本締め・超音波検査", "2026-11-19", "2026-12-10", 22, 100, 64, "sch_102", 3, "建方完了");
  insertSched.run("sch_104", orgId, "prj_01", "tr_05", "vnd_07", "折板屋根葺き・外壁ALCパネル・シーリング", "2026-12-11", "2027-01-11", 32, 70, 82, "sch_103", 4, "現在施工中・雨仕舞い12/26完了予定");
  insertSched.run("sch_105", orgId, "prj_01", "tr_11", "vnd_05", "電気先行配線・キュービクル据付・LED照明", "2026-12-18", "2027-02-12", 57, 35, 74, "sch_103", 5, "先行配管施工中");
  insertSched.run("sch_106", orgId, "prj_01", "tr_08", "vnd_03", "店舗内装仕上（LGS・PB・天井・長尺シート）", "2027-01-12", "2027-02-10", 30, 0, 110, "sch_104", 6, "外壁雨仕舞い完了後に着手（依存連動）");
  insertSched.run("sch_107", orgId, "prj_01", "tr_12", "vnd_06", "給排水衛生・空調換気機器取付・試運転", "2027-01-14", "2027-02-16", 34, 0, 56, "sch_104", 7, "天井ボード前にダクト吊込");
  insertSched.run("sch_108", orgId, "prj_01", "tr_14", "vnd_02", "足場解体・駐車場舗装・外構・完了検査", "2027-02-11", "2027-02-28", 18, 0, 42, "sch_106", 8, "2/25施主検査・2/28引渡し");

  // Project 2: ブランジェリー森の丘 (2026-11-15 ~ 2027-03-31)
  insertSched.run("sch_201", orgId, "prj_02", "tr_03", "vnd_02", "基礎・地中梁・土間コンクリート", "2026-11-15", "2026-12-26", 42, 90, 72, null, 1, "養生中");
  insertSched.run("sch_202", orgId, "prj_02", "tr_04", "vnd_01", "S造2F鉄骨建方・デッキプレート施工", "2027-01-08", "2027-01-24", 17, 0, 48, "sch_201", 2, "1/8工場製品検査後搬入");
  insertSched.run("sch_203", orgId, "prj_02", "tr_05", "vnd_07", "屋根・サイディング外壁・外部サッシ", "2027-01-25", "2027-02-20", 27, 0, 55, "sch_202", 3, "関東外装システム担当");
  insertSched.run("sch_204", orgId, "prj_02", "tr_08", "vnd_03", "店舗・厨房内装・防水・仕上工事", "2027-02-21", "2027-03-22", 30, 0, 88, "sch_203", 4, "厨房床塗床防水含む");
  insertSched.run("sch_205", orgId, "prj_02", "tr_11", "vnd_05", "電気・厨房動力・機器試運転・引渡", "2027-03-01", "2027-03-31", 31, 0, 45, "sch_203", 5, "3/28施主引渡検査");

  // 3. Field Documents (日報・週間報告・質疑書・チェックリスト・安全書類・竣工書類)
  const insertDoc = db.prepare(`
    INSERT INTO field_documents (
      id, organization_id, project_id, doc_type, doc_number, title,
      doc_date, status, weather, workers_count, content_json, notes, created_by_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertDoc.run(
    "doc_01", orgId, "prj_01", "daily_report", "DR-2026-1222",
    "柏の葉店 工事日報（外壁ALCパネル南面・電気先行配管）",
    "2026-12-22", "submitted", "晴れ（気温11℃）", 14,
    JSON.stringify({
      trades: [
        { vendor: "株式会社関東外装システム", trade: "屋根・外壁工事", count: 8, work: "南面・東面ALCパネル取付および目地金物確認" },
        { vendor: "明和電設株式会社", trade: "電気設備工事", count: 6, work: "売場天井内幹線ラック吊込・先行配管" },
      ],
      safety: "高所作業車フルハーネス着用確認済。強風予報なし。新規入場者2名へKY・送り出し教育実施。",
      next_plan: "明日12/23は西面ALC取付完了予定。シーリング養生開始。",
    }),
    "無事故・無災害", "高橋 翔太"
  );

  insertDoc.run(
    "doc_02", orgId, "prj_01", "rfi", "RFI-2026-004",
    "売場南面サッシ廻り水切り納まり・シーリング色番の確認",
    "2026-12-20", "open", "", 0,
    JSON.stringify({
      recipient: "一級建築士事務所 アーキライン設計 御中",
      question: "矩計図では水切り見付40mm表記ですが、ALCパネル厚100mmとの納まり上、見付50mm・ステンカラー色（近似色N-40）で施工してよろしいでしょうか？",
      answer: "",
      due_date: "2026-12-24",
    }),
    "シーリング材発注のため12/24午前中までに回答希望", "高橋 翔太"
  );

  insertDoc.run(
    "doc_03", orgId, "prj_01", "checklist", "CHK-2026-001",
    "S造店舗 外壁雨仕舞い・内装着工前 施工チェックリスト",
    "2026-12-22", "in_progress", "", 0,
    JSON.stringify({
      items: [
        { id: "c1", label: "折板屋根タイトフレーム溶接部・錆止めタッチアップ確認", checked: true },
        { id: "c2", label: "屋根水下側・パラペット笠木廻りの防水納まり確認", checked: true },
        { id: "c3", label: "ALCパネル目地幅（10mm±2mm）およびバックアップ材確認", checked: true },
        { id: "c4", label: "サッシ廻り一次・二次シーリング完了（打設厚み確保）", checked: false },
        { id: "c5", label: "天井内先行設備配管（電気・給排水・空調）の耐圧/通水検査完了", checked: false },
        { id: "c6", label: "土間コンクリート含水率確認（長尺シート施工前チェック）", checked: false },
      ],
    }),
    "内装着工（1/12）前に全項目クリア必須", "高橋 翔太"
  );

  insertDoc.run(
    "doc_04", orgId, "prj_01", "safety_doc", "SAF-2026-001",
    "柏の葉店 安全書類（グリーンファイル）・新規入場者名簿管理",
    "2026-12-21", "in_progress", "", 0,
    JSON.stringify({
      items: [
        { id: "s1", label: "施工体制台帳・施工体系図（現場掲示済）", checked: true },
        { id: "s2", label: "株式会社東葛鉄工所：作業員名簿・社会保険加入証明・玉掛け資格証", checked: true },
        { id: "s3", label: "株式会社関東外装システム：高所作業車資格・労災保険写し", checked: true },
        { id: "s4", label: "明和電設株式会社：電気工事士免状・新規入場者アンケート", checked: true },
        { id: "s5", label: "株式会社ケイ・インテリア：内装着工前グリーンファイル一式回収", checked: false },
      ],
    }),
    "1/12入場前にケイ・インテリア分を回収", "鈴木 美咲"
  );

  insertDoc.run(
    "doc_05", orgId, "prj_03", "handover_doc", "HND-2026-001",
    "南青山LUMINA 竣工書類・引渡図書準備リスト",
    "2026-12-22", "in_progress", "", 0,
    JSON.stringify({
      items: [
        { id: "h1", label: "竣工図（建築・電気・空調給排水 変更反映版）", checked: false },
        { id: "h2", label: "工事写真台帳（施工前・施工中・施工後・隠蔽部配管）", checked: true },
        { id: "h3", label: "設備機器取扱説明書・保証書ファイル（照明・空調・衛生）", checked: false },
        { id: "h4", label: "消防設備設置届・検査済証写し", checked: false },
        { id: "h5", label: "鍵引渡書・保証書（自社施工保証2年）", checked: false },
      ],
    }),
    "1/20引き渡し時にファイリング提出", "佐藤 健一"
  );

  // 4. Phase 4: AI Meeting Notes (Plaud-style Transcripts + Extracted Tasks & Change Orders)
  const insertMeeting = db.prepare(`
    INSERT INTO meeting_notes (
      id, organization_id, project_id, title, meeting_date, source_tool,
      participants, raw_transcript, summary, decisions_json, open_issues_json,
      carried_over_json, action_items_json, change_candidates_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertMeeting.run(
    "mtg_01", orgId, "prj_03",
    "南青山LUMINA 第4回現場定例打合せ（Plaud録音文字起こし）",
    "2026-12-21", "Plaud Note",
    "施主: 中村様 / 設計: N+1 吉田様 / 当社: 佐藤",
    `佐藤「本日は第4回定例打合せです。まず前回宿題だったフロントスチール建具は取付完了しました。」
中村様「すごく綺麗に収まってますね！ただエントランスが少し暗く感じるので、ダクトレールを1.5m延長して調光スポットライトを6灯追加したいです。追加費用はどれくらいになりますか？」
佐藤「概算で42万円前後（原価29万円想定）になりますが、12月24日までに正式見積を提出します。あと既存排水縦管の腐食更新98万円の見積、ご承認いかがでしょうか？」
中村様「排水管は安全最優先なのでOKです、明日社内で決裁通して返事します。それからレジ背面の左官仕上げの色見本、今週木曜までに現場に置いておいてください。」
吉田様「照明器具の納品予定日も明和電設さんに最終確認お願いします。」`,
    "フロント建具完了を確認。エントランス調光スポット6灯追加の要望が発生し見積提出予定。排水縦管腐食更新（98万円）は施主内諾済。左官色見本と照明納期の確認をアクション化。",
    JSON.stringify([
      "フロントスチール建具の取付・調整完了を施主・設計ともに確認承認",
      "既存排水縦管腐食更新工事（98万円）は施主側で翌日社内決裁予定",
    ]),
    JSON.stringify([
      "エントランス調光スポット6灯追加の正式見積提示と承認取得",
      "レジ背面左官仕上げの最終色番号決定",
    ]),
    JSON.stringify([
      "【前回引継ぎ】特注スポットライト器具のメーカー出荷日確定",
    ]),
    JSON.stringify([
      { id: "act_1", title: "レジ背面左官仕上げの色見本を現場へ手配", assignee: "佐藤 健一", due_date: "2026-12-24", approved: false, linked_task_id: null },
      { id: "act_2", title: "明和電設へ特注照明器具の最終納品日を確認", assignee: "高橋 翔太", due_date: "2026-12-23", approved: false, linked_task_id: null },
    ]),
    JSON.stringify([
      { id: "chg_1", title: "エントランス ダクトレール1.5m延長＋調光スポット6灯追加", reason: "定例打合せでの施主演出照度アップ要望", estimated_sales_amount: 420000, estimated_cost_amount: 290000, approved: false, linked_co_id: null },
    ])
  );

  insertMeeting.run(
    "mtg_02", orgId, "prj_01",
    "柏の葉店 施主・設計定例および内装業者選定前打合せ",
    "2026-12-18", "Plaud Note",
    "施主: 田中様 / 設計: アーキライン / 当社: 佐藤・高橋",
    `高橋「外壁ALCが7割完了し、12/26までに雨仕舞いを終えて1/12から内装へ入ります。」
田中様「順調ですね。駐車場の身障者スペースに雨除けの庇を追加できるか検討してもらえますか？概算65万円以内で収まればやりたいです。」
佐藤「鉄骨下地とアルミ庇で概算58万円程度、確認して12/25までに回答します。あとキュービクル搬入のレッカー申請を1/10までに所轄警察へ出します。」`,
    "外壁ALC 70%進捗・1/12内装着手予定を共有。駐車場身障者スペースの雨除け庇追加要望が発生。キュービクル搬入道路使用許可の申請期限を確認。",
    JSON.stringify([
      "12/26外壁雨仕舞い完了、1/12店舗内装着工の工程を合意",
    ]),
    JSON.stringify([
      "駐車場身障者スペース雨除け庇の追加可否・見積回答",
    ]),
    JSON.stringify([]),
    JSON.stringify([
      { id: "act_3", title: "キュービクル搬入レッカーの道路使用許可申請", assignee: "高橋 翔太", due_date: "2027-01-10", approved: false, linked_task_id: null },
    ]),
    JSON.stringify([
      { id: "chg_2", title: "駐車場身障者スペース 雨除けアルミ庇・鉄骨下地追加工事", reason: "施主開発部からの利便性向上要望", estimated_sales_amount: 580000, estimated_cost_amount: 410000, approved: false, linked_co_id: null },
    ])
  );

  // 5. Phase 4: Historical Unit Price Database (for anomaly detection in Quote AI)
  const insertPrice = db.prepare(`
    INSERT INTO unit_price_history (
      id, organization_id, trade_category_id, item_name, unit,
      unit_price, vendor_name, recorded_month, project_type
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const priceRows: [string, string, string, string, number, string, string, string][] = [
    ["up_01", "tr_01", "外部枠組足場（シート養生共）", "㎡", 1350, "株式会社関東外装システム", "2026-09", "S造店舗新築"],
    ["up_02", "tr_03", "基礎コンクリート打設（ポンプ車共）", "㎥", 22500, "株式会社サンライズ基礎工業", "2026-10", "S造店舗新築"],
    ["up_03", "tr_04", "S造鉄骨製作・建方（Mグレード）", "t", 465000, "株式会社東葛鉄工所", "2026-09", "S造店舗新築"],
    ["up_04", "tr_05", "折板屋根（t=0.8 ペフ付）", "㎡", 7800, "株式会社関東外装システム", "2026-11", "S造店舗新築"],
    ["up_05", "tr_05", "外壁ALCパネル（t=100 施工共）", "㎡", 14200, "株式会社関東外装システム", "2026-11", "S造店舗新築"],
    ["up_06", "tr_08", "間仕切LGS65＋PB12.5両面貼り", "㎡", 5400, "株式会社ケイ・インテリア", "2026-10", "S造店舗新築"],
    ["up_07", "tr_08", "店舗用長尺塩ビシート貼り（下地調整共）", "㎡", 4200, "有限会社柏内装サービス", "2026-10", "店舗内装改修"],
    ["up_08", "tr_09", "内壁EP塗装（パテ処理2回・仕上2回）", "㎡", 1950, "株式会社ケイ・インテリア", "2026-11", "店舗内装改修"],
    ["up_09", "tr_11", "店舗ベースLED照明器具（取付配線共）", "台", 18500, "明和電設株式会社", "2026-11", "S造店舗新築"],
    ["up_10", "tr_12", "給排水衛生設備（店舗トイレ・手洗一式）", "式", 1250000, "株式会社アクア設備エンジニアリング", "2026-11", "店舗内装改修"],
    ["up_11", "tr_13", "業務用天井カセット4方向エアコン（5馬力・配管共）", "台", 485000, "株式会社アクア設備エンジニアリング", "2026-10", "S造店舗新築"],
    ["up_12", "tr_14", "駐車場アスファルト舗装（t=50 路盤共）", "㎡", 4900, "株式会社サンライズ基礎工業", "2026-08", "S造店舗新築"],
  ];
  for (const r of priceRows) {
    insertPrice.run(r[0], orgId, r[1], r[2], r[3], r[4], r[5], r[6], r[7]);
  }

  // 6. Phase 5: Construction Photos (with deliberate missing phases so Missing-Photo Detector works!)
  const insertPhoto = db.prepare(`
    INSERT INTO construction_photos (
      id, organization_id, project_id, trade_category_id, location_name,
      phase, taken_at, caption, ai_comment, image_data
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertPhoto.run(
    "pho_01", orgId, "prj_01", "tr_03", "北側通り 基礎フーチング", "before", "2026-10-14",
    "掘削・砕石地業完了 確認",
    "所定根切り深さ・砕石転圧状況および防湿シート敷設を確認。地盤の異常・湧水なし。",
    makePhotoSvgDataUrl("#334155", "#475569", "CW-2026-001 柏の葉店", "基礎・コンクリート工事", "北側通り 基礎フーチング", "施工前", "2026-10-14")
  );
  insertPhoto.run(
    "pho_02", orgId, "prj_01", "tr_03", "北側通り 基礎フーチング", "during", "2026-10-28",
    "基礎配筋検査（主筋D16・あばら筋D10@200）",
    "設計図通りかぶり厚さ60mm以上、定着長さ・継手位置を検尺にて確認。配筋検査合格。",
    makePhotoSvgDataUrl("#1e3a5f", "#2b5876", "CW-2026-001 柏の葉店", "基礎・コンクリート工事", "北側通り 基礎フーチング", "施工中", "2026-10-28")
  );
  insertPhoto.run(
    "pho_03", orgId, "prj_01", "tr_03", "北側通り 基礎フーチング", "after", "2026-11-16",
    "基礎・土間コンクリート脱型後 仕上確認",
    "ジャンカ・ひび割れ等の不具合なし。アンカーボルト通り芯・レベル誤差±2mm以内を確認。",
    makePhotoSvgDataUrl("#0f2540", "#1b4965", "CW-2026-001 柏の葉店", "基礎・コンクリート工事", "北側通り 基礎フーチング", "施工後", "2026-11-16")
  );
  insertPhoto.run(
    "pho_04", orgId, "prj_01", "tr_04", "売場中央 鉄骨柱脚・梁接合部", "during", "2026-11-28",
    "S造鉄骨建方・高力ボルト本締めマーキング確認",
    "1次締め・マーキング・ピンテール破断を確認。建入れ精度1/1000以内で良好。",
    makePhotoSvgDataUrl("#1b3b6f", "#335c99", "CW-2026-001 柏の葉店", "鉄骨工事", "売場中央 鉄骨柱脚・梁接合部", "施工中", "2026-11-28")
  );
  insertPhoto.run(
    "pho_05", orgId, "prj_01", "tr_05", "南面外壁 ALCパネル", "during", "2026-12-21",
    "外壁ALCパネル（t=100）建込み・目地確認",
    "イナズマプレート取付・目地幅10mm均一確保を確認。次工程にてシーリング施工予定。",
    makePhotoSvgDataUrl("#0f3d5e", "#246a73", "CW-2026-001 柏の葉店", "屋根・外壁工事", "南面外壁 ALCパネル", "施工中", "2026-12-21")
  );
  insertPhoto.run(
    "pho_06", orgId, "prj_03", "tr_12", "バックヤード PS内排水縦管", "before", "2026-11-04",
    "既存排水縦管 腐食・漏水跡確認（追加工事根拠）",
    "既存解体後、排水縦管継手部に著しい腐食と漏水跡を発見。施主報告および全面更新の根拠写真。",
    makePhotoSvgDataUrl("#5c2626", "#8c3b3b", "CW-2026-003 南青山LUMINA", "給排水衛生設備工事", "バックヤード PS内排水縦管", "施工前", "2026-11-04")
  );
  insertPhoto.run(
    "pho_07", orgId, "prj_03", "tr_12", "バックヤード PS内排水縦管", "after", "2026-11-18",
    "耐火二層管へ全面更新・満水試験合格",
    "新規耐火二層管へ更新完了。防露巻付・支持金物ピッチ確認および満水試験にて漏水なしを確認。",
    makePhotoSvgDataUrl("#14532d", "#166534", "CW-2026-003 南青山LUMINA", "給排水衛生設備工事", "バックヤード PS内排水縦管", "施工後", "2026-11-18")
  );
}
