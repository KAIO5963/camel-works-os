# CAMEL WORKS OS 設計書・開発計画書

> **プロジェクト名**: CAMEL WORKS OS（施工管理・経営統合業務基盤）  
> **対象フェーズ**: Phase 1（基幹システム）実装 ＋ Phase 2〜5・将来SaaS化を見据えた全体設計  
> **基本コンセプト**: **「一度入力した情報を、すべての管理業務に連動させる」**

---

## 1. 要件の整理と不足機能の提案（建設業実務・法規制観点）

### 1-1. 要件の構造整理

本システムは、**「現場監督1人で複数現場（3〜5現場）を同時管理しつつ、経営層がリアルタイムに粗利と資金繰りを把握する」**ことを中核ミッションとしています。要件を以下の5つのドメインに整理しました。

| ドメイン | 対象機能 | 主な目的 |
|---|---|---|
| **① 基幹マスタ・案件基盤** | 認証・権限、案件管理、協力業者管理、標準工種マスタ | 二重入力の起点排除・会社資産（単価/業者評価）の蓄積 |
| **② 施工・手配オペレーション** | タスク管理、見積依頼（自動逆算）、発注管理、工程管理 | 発注漏れ・手配漏れゼロ化、属人化の解消 |
| **③ 原価・利益・経営管理** | 見積・積算、実行予算・原価管理、請求/支払、キャッシュフロー、追加変更工事 | リアルタイム粗利把握、予算超過の即時検知、資金ショート防止 |
| **④ 現場自動化・AI連携** | AI議事録・音声（Plaud連携）、工事写真台帳、図面拾い、帳票自動作成 | 事務作業時間の大幅削減、追加工事の請求漏れ防止 |
| **⑤ ガバナンス・SaaS基盤** | 監査ログ、論理削除・復元、承認ワークフロー、マルチテナント分離 | 誤発注防止・内部統制・将来的な他社SaaS展開 |

### 1-2. 建設業特有の商習慣・法改正を踏まえた不足機能と改善提案

S造店舗新築・内装改修の実務および近年の法改正を踏まえ、**起業初期から設計に組み込むべき不足機能**を提案します。

| # | 提案機能 | 実務上の理由・背景 | 導入推奨 |
|---|---|---|---|
| 1 | **インボイス制度（適格請求書）＆課税区分管理** | 協力業者マスタに「適格請求書発行事業者登録番号（T+13桁）」「免税事業者フラグ（経過措置80%控除など）」を持たせないと、支払時の仕入税額控除額が狂い、実質粗利の把握や経理連携で毎回手戻りが発生します。 | **Phase 1（DB/UI対応済）** |
| 2 | **建設業法・下請法コンプライアンスチェック** | 2024年改正建設業法・下請法では、注文書・請書の書面/電子交付義務や、特定建設業における「検収後50日以内（一般は60日以内）の支払サイト」、建設業許可（知事/大臣・業種・有効期限）の管理が必須です。許可期限切れアラート・支払サイト警告を組み込みます。 | **Phase 1〜2** |
| 3 | **出来高査定・分割発注・相殺（協力会費等）管理** | S造店舗新築では鉄骨・設備・内装など複数月に跨る工種が多く、一括払いだけでなく「着手金・中間金・竣工金」や「月次出来高査定（％指定）」が発生します。発注額に対する出来高累計・残額管理と、安全協力会費の控除設定を想定します。 | **Phase 2** |
| 4 | **S造新築・改修向け「標準工種テンプレート」一括生成** | 案件登録のたびに20工種を手入力するのは最大のボトルネックです。案件作成時に「S造店舗新築テンプレート」「店舗内装改修テンプレート」を選択するだけで、実行予算の工種枠＋逆算マイルストーン＋初期タスクを一括生成します。 | **Phase 1（実装済）** |
| 5 | **発注・金額確定の「人間承認ゲート」強制** | AIや自動化が進むほど「誤発注・誤送信」のリスクが高まります。発注ステータスを `下書き → 承認待ち → 承認済・発注済 → 請書回収済 → 検収済` とし、承認権限者（代表・管理者）の承認なしに発注済・外部送信できない仕組みにします。 | **Phase 1（実装済）** |
| 6 | **電子契約・会計ソフト連携口（freee / マネーフォワード / クラウドサイン等）** | 起業直後の少人数経営では「経理への二重入力」も重い負担です。CSV/API連携を前提に勘定科目コード・補助科目・インボイス番号を保持しておきます。 | **Phase 2〜3** |
| 7 | **現場片手操作モード（スマホ特化クイック操作）** | 現場監督は移動中・現場巡回中にスマホ片手で操作します。PCはExcelライクな高密度テーブル、スマホは「今日のタスク完了」「期限超過チェック」「業者へのワンタップ発信」に特化したレスポンシブ設計とします。 | **Phase 1（実装済）** |
| 8 | **過去単価データベースの自動蓄積** | 見積回答や発注確定のたびに「工種・仕様・単価・業者・年月・地域」を自動蓄積することで、次回見積時の異常単価検知と相見積比較の精度が飛躍的に向上します。 | **Phase 1（基盤）〜4** |

---

## 2. 業務フローの設計

### 2-1. 建設業務エンドツーエンド連動フロー

「案件登録」を起点に、見積・実行予算・工程・発注・原価・キャッシュフローが途切れなく連動する業務フローです。

```mermaid
flowchart TD
    S1["1. 案件登録 (自動採番・テンプレート適用)"] --> S2["2. 初期実行予算枠 & 初期タスク自動生成"]
    S2 --> S3["3. 見積・積算 / 施主契約確定"]
    S3 --> S4["4. 工程表作成 & 工種別着工日設定"]
    S4 --> S5["5. 見積依頼・発注期限の自動逆算 (45/30/25/21/7/1日前)"]
    S5 --> S6["6. 協力業者へ相見積依頼 (メール自動生成)"]
    S6 --> S7["7. 相見積比較・業者選定 & 過去単価照合"]
    S7 --> S8["8. 発注書作成 -> 管理者承認ゲート"]
    S8 --> S9["9. 発注確定 -> 実行予算『発注済金額』へ自動連動"]
    S9 --> S10["10. 注文請書回収 & 施工管理・写真・AI議事録"]
    S10 --> S11["11. 追加変更工事検知 -> 施主承認 -> 変更予算へ連動"]
    S10 --> S12["12. 検収・請求照合 -> 支払・入金実績 -> 資金繰り更新"]
    S12 --> S13["13. 実績単価・業者評価をマスタへ自動蓄積"]
```

### 2-2. 見積依頼〜発注承認のガードレールフロー

```mermaid
stateDiagram-v2
    [*] --> 見積依頼前: 施工開始日から逆算生成
    見積依頼前 --> 見積依頼済: 依頼書・メール送付
    見積依頼済 --> 回答受領済: 金額・条件入力
    回答受領済 --> 業者選定済: 相見積比較で採用
    業者選定済 --> 発注下書き: ワンクリック発注書生成
    発注下書き --> 承認待ち: 現場監督が承認申請
    承認待ち --> 発注下書き: 差戻し (理由記録)
    承認待ち --> 承認済_発注済: 代表/管理者が承認 (予算へ自動計上)
    承認済_発注済 --> 請書回収済: 注文請書受領チェック
    請書回収済 --> 検収完了: 施工完了・出来高確認
    検収完了 --> [*]
```

---

## 3. 最適な技術構成の選定

**「少人数・プログラミング経験が少なくても保守できること」「ランニングコストを極小化すること」「将来SaaS化しても作り直さずに済むこと」**の3軸で選定しました。

### 3-1. 推奨本番スタック（成長・SaaS対応）とPhase 1プロトタイプ構成

| レイヤー | 推奨本番構成（Phase 1本番〜Phase 5） | 選定理由 | 今回のローカルプロトタイプ構成 |
|---|---|---|---|
| **フロントエンド** | **Next.js (App Router) + TypeScript** | UIとAPIを1つのリポジトリ・1つの言語（TS）で統一でき、少人数運用に最適。SSR/CSRの併用で高速。 | **Next.js (App Router) + TypeScript**（同一構成） |
| **UI / スタイリング** | **Tailwind CSS + コンポーネント基盤** | 白×ネイビーの業務UIとExcelライク表を高速に統一設計可能。レスポンシブ対応が容易。 | **Tailwind CSS v4 + 自社共通UIコンポーネント** |
| **バックエンド API** | **Next.js Route Handlers（＋Phase 4のみ軽量Pythonワーカー）** | Phase 1〜3はNext.js単体で完結させ運用対象を最小化。図面拾い・重いPDF/音声処理のみPython分離。 | **Next.js Route Handlers (REST API)** |
| **データベース** | **PostgreSQL (Supabase)** | 建設業の原価・予算・発注・入出金は厳格なトランザクションとリレーショナル集計が必須。RLSでマルチテナント分離も強力。 | **SQLite (`better-sqlite3`)** ※PostgreSQL移行を前提とした完全リレーショナルSQLスキーマ |
| **認証・権限** | **Supabase Auth (Email + MFA + RBAC)** | 認証セキュリティを自前保守せず、DBのRLSと直結できる。 | **独自セッション認証 (scryptハッシュ + HttpOnly Cookie + RBAC)** |
| **ファイル保存** | **Supabase Storage または Cloudflare R2** | 工事写真・PDF見積書・図面は容量が増えやすいため、エグレス無料のR2併用が長期的に最も安価。 | ローカルファイル/DBメタデータ管理 |
| **AI連携 (Phase 4)** | **Claude API（見積抽出・議事録構造化） + OpenAI Whisper / Plaud連携** | 日本語業務文書・複雑な見積明細のJSON構造化はClaudeが極めて高精度。抽出結果は必ず人間承認UIを通す。 | Phase 4でAPIアダプタ接続 |
| **自動化・通知** | **n8n（または Supabase Cron + Resend/LINE/Slack通知）** | 発注期限アラート・Plaud Webhook受信・定型メール送信をノーコードに近い形で運用変更可能。 | 画面内リアルタイム自動アラートエンジン実装済 |
| **帳票出力** | **HTML/CSS印刷PDF（`@media print`） + SheetJS / ExcelJS** | 日本の建設帳票（発注書・見積依頼書・実行予算表）はレイアウト崩れが少ないHTML→PDFとExcelネイティブ出力の併用が最善。 | **発注書印刷/PDF出力 + Excel(TSV)貼付/CSV出力** 実装済 |
| **ホスティング** | **Vercel (Pro / Hobby) + GitHub** | GitHubプッシュで自動デプロイ・プレビュー環境・ロールバックが自動化され運用負荷が最小。 | ローカルNext.jsサーバー（即時起動・検証可能） |

> [!TIP]
> **なぜ最初は「Next.js単体＋RDB」に絞るべきか？**  
> 初期からマイクロサービスやPythonバックエンドを並列運用すると、保守コストが2倍以上になります。Phase 1〜3は **Next.js + PostgreSQL（プロトタイプではSQLite）** のモノリスで堅牢に組み、Phase 4の図面拾い・大量音声処理のタイミングでのみ非同期ワーカーを追加するのが最も失敗しない進め方です。

---

## 4. データベース設計・ER図

将来的な **SaaS（マルチテナント）対応**、**誤削除時の復元（`deleted_at`）**、**操作履歴（`audit_logs`）** を Phase 1 から全主要テーブルに標準装備しています。

### 4-1. 全体ER図（Phase 1実装テーブル＋Phase 2〜4拡張予定）

```mermaid
erDiagram
    organizations ||--o{ users : "所属"
    organizations ||--o{ projects : "所有"
    organizations ||--o{ vendors : "登録"
    organizations ||--o{ trade_categories : "工種マスタ"
    organizations ||--o{ audit_logs : "監査履歴"

    projects ||--o{ budget_items : "工種別実行予算"
    projects ||--o{ rfqs : "見積依頼"
    projects ||--o{ purchase_orders : "発注"
    projects ||--o{ tasks : "現場タスク"
    projects ||--o{ change_orders : "追加変更工事"
    projects ||--o{ cashflow_entries : "入出金予定実績"
    projects ||--o{ meeting_notes : "AI議事録"

    trade_categories ||--o{ budget_items : "分類"
    trade_categories ||--o{ rfqs : "対象工種"
    trade_categories ||--o{ purchase_orders : "発注工種"

    vendors ||--o{ rfqs : "見積先"
    vendors ||--o{ purchase_orders : "発注先"
    vendors ||--o{ vendor_unit_prices : "過去単価履歴"

    rfqs ||--o| purchase_orders : "採用から転記"
    budget_items ||--o{ purchase_orders : "原価紐付け"

    organizations {
        text id PK
        text name
        text tax_mode_default
        datetime created_at
    }
    users {
        text id PK
        text organization_id FK
        text email
        text name
        text role
        text password_hash
        datetime created_at
    }
    projects {
        text id PK
        text organization_id FK
        text project_code
        text name
        text address
        text client_name
        text designer_name
        text construction_type
        text status
        date start_date
        date end_date
        integer contract_amount
        text manager_user_id FK
        integer progress_rate
        datetime deleted_at
    }
    vendors {
        text id PK
        text organization_id FK
        text company_name
        text contact_name
        text phone
        text email
        text trades_json
        text service_area
        text payment_terms
        text invoice_number
        text license_info
        integer quality_rating
        integer speed_rating
        datetime deleted_at
    }
    trade_categories {
        text id PK
        text organization_id FK
        text code
        text name
        integer sort_order
        integer rfq_days_before
        integer quote_due_days_before
        integer decision_days_before
        integer order_due_days_before
        integer pre_meeting_days_before
        integer final_check_days_before
    }
    budget_items {
        text id PK
        text organization_id FK
        text project_id FK
        text trade_category_id FK
        text item_name
        integer contract_allocation
        integer initial_budget
        integer revised_budget
        integer estimated_unordered
        integer billed_amount
        integer paid_amount
        text notes
        datetime deleted_at
    }
    rfqs {
        text id PK
        text organization_id FK
        text project_id FK
        text trade_category_id FK
        text vendor_id FK
        text title
        date work_start_date
        date rfq_due_date
        date quote_due_date
        date decision_due_date
        date order_due_date
        date pre_meeting_date
        date final_check_date
        integer quoted_amount
        text status
        text notes
        datetime deleted_at
    }
    purchase_orders {
        text id PK
        text organization_id FK
        text order_number
        text project_id FK
        text budget_item_id FK
        text trade_category_id FK
        text vendor_id FK
        text rfq_id FK
        text title
        integer order_amount
        date order_date
        date delivery_date
        text payment_terms
        text approval_status
        text approved_by_user_id FK
        datetime approved_at
        boolean ack_received
        date ack_received_date
        text work_status
        datetime deleted_at
    }
    tasks {
        text id PK
        text organization_id FK
        text project_id FK
        text assignee_user_id FK
        text title
        text category
        text priority
        text status
        date due_date
        text source_type
        text source_id
        datetime deleted_at
    }
    audit_logs {
        text id PK
        text organization_id FK
        text user_id FK
        text action
        text entity_type
        text entity_id
        text summary
        text diff_json
        datetime created_at
    }
```

### 4-2. 金額・税計算の設計原則

- DB上のすべての金額カラム（`contract_amount`, `initial_budget`, `revised_budget`, `quoted_amount`, `order_amount` 等）は **「税抜・整数円（INTEGER）」** で統一保持します（浮動小数点誤差を完全排除）。
- UIヘッダーの「税込 / 税抜」切替スイッチで、表示時に消費税（標準10%、端数切捨て）を一括換算します。
- 実行予算の **「発注済金額」は手入力させず、`purchase_orders` テーブルの承認済発注額（`approval_status = 'approved'`）を SQL 集計で自動連動** します（二重入力の排除）。

---

## 5. 画面一覧・画面遷移図

### 5-1. 画面遷移図

```mermaid
flowchart LR
    LOGIN["ログイン画面 /login"] --> DASH["経営・現場ダッシュボード /"]
    DASH --> PROJ["案件・現場一覧 /projects"]
    PROJ --> PROJD["案件詳細・収支サマリ /projects/:id"]
    DASH --> VENDOR["協力業者マスタ /vendors"]
    DASH --> TASK["タスク管理 (片手操作対応) /tasks"]
    DASH --> RFQ["見積依頼・逆算・相見積 /rfqs"]
    RFQ --> ORDER["発注管理・承認・発注書印刷 /orders"]
    ORDER --> BUDGET["実行予算・原価管理 (Excel編集) /budgets"]
    PROJD --> BUDGET
    PROJD --> RFQ
    PROJD --> ORDER
    PROJD --> TASK
    DASH --> SET["設定・逆算マスタ・監査ログ・ゴミ箱 /settings"]
```

### 5-2. 画面一覧（Phase 1 実装対象 ＋ 将来拡張）

| 画面ID | パス | 画面名 | 主な機能 | Phase |
|---|---|---|---|---|
| SCR-00 | `/login` | ログイン | メール/パスワード認証、ロール切替テスト用クイックログイン | **Phase 1** |
| SCR-01 | `/` | ダッシュボード | 全現場粗利・進捗、本日/期限超過タスク、直近発注予定、アラート一覧、月別収支 | **Phase 1** |
| SCR-02 | `/projects` | 案件・現場管理 | 自動採番、テンプレート連動登録、検索・絞り込み・ソート、詳細遷移 | **Phase 1** |
| SCR-03 | `/projects/[id]` | 案件統合詳細 | 対象現場の原価サマリ・見積・発注・タスクを一画面で俯瞰 | **Phase 1** |
| SCR-04 | `/vendors` | 協力業者管理 | 業者マスタCRUD、インボイス/許可証管理、評価★、過去発注実績・単価自動集計 | **Phase 1** |
| SCR-05 | `/tasks` | タスク管理 | 現場別/期限別フィルター、スマホ片手ワンタップ完了、クイック登録 | **Phase 1** |
| SCR-06 | `/rfqs` | 見積依頼・相見積管理 | 施工日からの6段階自動逆算、相見積横並び比較、依頼メール自動生成、ワンクリック発注転記 | **Phase 1** |
| SCR-07 | `/orders` | 発注管理・承認 | 自動採番、承認ワークフロー、注文請書回収管理、発注書印刷/PDF出力 | **Phase 1** |
| SCR-08 | `/budgets` | 実行予算・原価管理 | Excelライク直接セル編集、TSV一括コピペ取込、CSV出力、予算超過自動アラート | **Phase 1** |
| SCR-09 | `/settings` | 運用設定・監査・復元 | 工種別逆算日数カスタマイズ、操作履歴（Audit Log）、ゴミ箱からのデータ復元 | **Phase 1** |
| SCR-10 | `/cashflow` | 請求・支払・資金繰り | 入出金予定/実績、12ヶ月資金残高予測、資金ショート警告 | Phase 2 |
| SCR-11 | `/changes` | 追加変更工事管理 | 9段階ステータス管理、施主承認〜変更予算自動連動 | Phase 2 |
| SCR-12 | `/schedule` | 工程管理（ガント） | 全体/月間/週間工程、依存関係自動再計算、Excel/PDF出力 | Phase 3 |
| SCR-13 | `/ai-meetings` | AI議事録・音声連携 | Plaud連携、決定/未決/タスク/追加工事候補のAI抽出・承認 | Phase 4 |
| SCR-14 | `/photos` | 工事写真・台帳管理 | 一括アップロード、工種/施工前後分類、AIコメント、台帳PDF | Phase 5 |

---

## 6. 機能間のデータ連携設計（「一度入力→全連動」）

| トリガー操作 | 自動連動先 | 自動実行される処理 | 削減される二重作業 |
|---|---|---|---|
| **案件を新規登録**（テンプレート選択） | 実行予算・タスク | S造新築/内装改修に応じた標準工種予算枠と初期タスクを一括生成 | 現場立ち上げ時のExcel雛形コピー・手作業転記 |
| **見積依頼で施工開始日を入力** | 見積依頼・タスク | 工種別リードタイムに基づき、見積依頼(45日前)〜最終確認(1日前)の6期限を自動逆算し、発注期限タスクを自動生成 | 工程表とカレンダーを見比べながらの手計算・手配漏れ |
| **相見積比較で「採用→発注書作成」** | 発注管理 | 案件・工種・業者・見積金額・支払条件を自動転記した発注書下書きを生成 | 見積書から発注書Excelへの金額・社名転記ミス |
| **管理者が発注書を「承認」** | 実行予算・協力業者実績・監査ログ | 該当現場・工種の「発注済金額」へ即時反映し、「最終予測原価・粗利・予算超過」を再計算。業者別の累計実績・過去単価にも自動集計 | 原価管理表への発注額転記・月末締めの手集計 |
| **実行予算のセルを直接編集 / Excel貼付** | ダッシュボード・アラート | 全社予測粗利・粗利率・予算超過アラートをリアルタイム再計算 | 経営会議資料のための手作業集計 |
| **任意の登録・編集・削除・承認** | 監査ログ・ゴミ箱 | 操作者・時刻・変更内容を自動記録。削除時は論理削除とし、管理画面からワンクリック復元可能 | 「誰がいつ金額を変えたか不明」「誤削除で復旧不能」の防止 |

---

## 7. 開発ロードマップ（Phase 1〜5）

```mermaid
flowchart LR
    P1["Phase 1: 基幹システム (1〜4週)"] --> P2["Phase 2: 経営管理 (5〜8週)"]
    P2 --> P3["Phase 3: 工程・自動化 (9〜12週)"]
    P3 --> P4["Phase 4: AI業務連携 (13〜18週)"]
    P4 --> P5["Phase 5: 高度自動化・SaaS化 (19週〜)"]
```

- **Phase 1 完了条件**: 1〜5現場の実案件を載せて「案件登録 → 見積依頼（逆算）→ 相見積比較 → 発注承認 → 実行予算・粗利のリアルタイム把握」が紙・Excelなしで完結すること。
- **Phase 2 完了条件**: 今後12ヶ月の資金残高と追加変更工事の未請求漏れがゼロになること。
- **Phase 3 完了条件**: 工程表の日程変更が発注期限と現場監督へのリマインド通知に自動連動すること。
- **Phase 4〜5 完了条件**: Plaud録音・見積PDF・請求書・工事写真の事務処理時間を70%以上削減し、他社テナント払い出し可能なSaaS品質へ引き上げること。

---

## 8. 月額ランニングコスト試算

起業初期は無料枠を最大限活用し、**月額 約 ¥200〜¥7,000** で自社運用を開始できる現実的なコスト設計です。

| 項目 | 起業初期（Phase 1〜2・自社1〜3名） | 成長期（Phase 3〜4・自社5〜10名・AI活用） | SaaS展開期（導入20社・100名規模） |
|---|---|---|---|
| **Vercel（アプリ公開）** | 無料 (Hobby) 〜 約¥3,000 (Pro) | 約¥3,000 (Pro 1席) | 約¥15,000〜¥30,000 |
| **Supabase（PostgreSQL / Auth）** | 無料 (Free) 〜 約¥3,800 (Pro) | 約¥3,800 (Pro・自動バックアップ付) | 約¥15,000〜¥40,000 (Compute拡張) |
| **ファイル保存（R2 / Storage）** | 無料枠内 | 約¥500〜¥1,500 | 約¥5,000〜¥15,000 |
| **AI API（Claude / OpenAI）** | ¥0（Phase 4前） | 約¥3,000〜¥10,000（議事録・見積読取） | 約¥30,000〜¥80,000（従量課金） |
| **自動化（n8n / メール配信）** | ¥0（無料枠） | 約¥1,500〜¥3,500（VPS自前構築 or Cloud） | 約¥8,000〜¥20,000 |
| **ドメイン・SSL** | 約¥200/月（年額換算） | 約¥200/月 | 約¥500/月 |
| **月額合計目安** | **¥200 〜 ¥7,000 / 月** | **¥12,000 〜 ¥22,000 / 月** | **¥73,500 〜 ¥185,500 / 月** |

> [!NOTE]
> **有料サービス契約前のお約束**: 商用運用で Supabase Pro（自動日次バックアップ付き）や Vercel Pro・AI API を契約する際は、必ず事前にご確認のうえ進めます。今回のプロトタイプは**完全無料・ローカル完結**で動作します。

---

## 9. Phase 1 実装計画（今回のプロトタイプ実装範囲）

本プロトタイプでは、見た目だけのモックアップではなく、**SQLiteデータベースへの実永続化・全画面CRUD・検索/絞り込み/ソート・リアルタイム自動集計・認証/権限・監査ログ・ゴミ箱復元**をすべて動作させます。

1. **データベース層 (`src/lib/db.ts`, `src/lib/seed.ts`)**:
   - マルチテナント対応スキーマ自動初期化、S造店舗新築・内装改修のリアルな建設サンプルデータ（4現場、8協力業者、14標準工種、実行予算明細、見積依頼・相見積、発注書、現場タスク、監査ログ）を投入。
2. **認証・権限・監査層 (`src/lib/auth.ts`, `src/lib/audit.ts`)**:
   - scrypt パスワードハッシュ + HttpOnly セッションCookie認証。
   - `admin`（代表取締役：全権限・発注承認可）/ `manager`（現場監督：登録・編集・承認申請可）/ `staff`（事務・経理：閲覧・請書/請求入力可）。
3. **REST API層 (`src/app/api/**`)**:
   - `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`
   - `/api/dashboard`（リアルタイム粗利・アラート・タスク・発注予定・月別収支集計）
   - `/api/projects`, `/api/projects/[id]`（案件自動採番・テンプレートからの予算/タスク一括生成）
   - `/api/vendors`, `/api/vendors/[id]`（業者マスタ＋発注実績・過去単価自動集計）
   - `/api/tasks`, `/api/tasks/[id]`（現場別・期限別タスク管理）
   - `/api/rfqs`, `/api/rfqs/[id]`, `/api/rfqs/[id]/convert-to-order`（自動逆算・相見積・発注書自動転記）
   - `/api/orders`, `/api/orders/[id]`（発注自動採番・承認ゲート・請書回収・予算連動）
   - `/api/budgets`, `/api/budgets/[id]`, `/api/budgets/bulk`（直接セル編集・Excel TSV一括貼り付け・CSV出力）
   - `/api/trades`, `/api/audit-logs`, `/api/trash`（逆算日数設定・操作履歴・ゴミ箱復元）
4. **UI層（白基調 × ネイビー・左サイドバー・税込/税抜一括切替・レスポンシブ片手操作対応）**:
   - 全画面日本語完全対応、3桁カンマ区切り、ステータス色分け、印刷用発注書レイアウト実装。
