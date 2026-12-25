import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { seedInitialData } from "./seed";
import { seedPhase2Data } from "./seed-phase2";
import { seedPhase345Data } from "./seed-phase345";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "camel-works.db");

declare global {
  var __camelWorksDb: DatabaseSync | undefined;
}

function initializeSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tax_mode_default TEXT NOT NULL DEFAULT 'excl',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('admin','manager','staff')),
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS trade_categories (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      rfq_days_before INTEGER NOT NULL DEFAULT 45,
      quote_due_days_before INTEGER NOT NULL DEFAULT 30,
      decision_days_before INTEGER NOT NULL DEFAULT 25,
      order_due_days_before INTEGER NOT NULL DEFAULT 21,
      pre_meeting_days_before INTEGER NOT NULL DEFAULT 7,
      final_check_days_before INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      project_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      client_name TEXT NOT NULL DEFAULT '',
      client_contact TEXT NOT NULL DEFAULT '',
      designer_name TEXT NOT NULL DEFAULT '',
      construction_type TEXT NOT NULL DEFAULT 'S造店舗新築',
      status TEXT NOT NULL DEFAULT 'estimating',
      start_date TEXT NOT NULL DEFAULT '',
      end_date TEXT NOT NULL DEFAULT '',
      contract_amount INTEGER NOT NULL DEFAULT 0,
      manager_user_id TEXT REFERENCES users(id),
      progress_rate INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      company_name TEXT NOT NULL,
      contact_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      trades_json TEXT NOT NULL DEFAULT '[]',
      service_area TEXT NOT NULL DEFAULT '',
      payment_terms TEXT NOT NULL DEFAULT '月末締め翌月末払い',
      invoice_number TEXT NOT NULL DEFAULT '',
      license_info TEXT NOT NULL DEFAULT '',
      quality_rating INTEGER NOT NULL DEFAULT 4,
      speed_rating INTEGER NOT NULL DEFAULT 4,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS budget_items (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      project_id TEXT NOT NULL REFERENCES projects(id),
      trade_category_id TEXT NOT NULL REFERENCES trade_categories(id),
      item_name TEXT NOT NULL,
      contract_allocation INTEGER NOT NULL DEFAULT 0,
      initial_budget INTEGER NOT NULL DEFAULT 0,
      revised_budget INTEGER NOT NULL DEFAULT 0,
      estimated_unordered INTEGER NOT NULL DEFAULT 0,
      billed_amount INTEGER NOT NULL DEFAULT 0,
      paid_amount INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS rfqs (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      project_id TEXT NOT NULL REFERENCES projects(id),
      trade_category_id TEXT NOT NULL REFERENCES trade_categories(id),
      vendor_id TEXT NOT NULL REFERENCES vendors(id),
      title TEXT NOT NULL,
      work_start_date TEXT NOT NULL,
      rfq_due_date TEXT NOT NULL,
      quote_due_date TEXT NOT NULL,
      decision_due_date TEXT NOT NULL,
      order_due_date TEXT NOT NULL,
      pre_meeting_date TEXT NOT NULL,
      final_check_date TEXT NOT NULL,
      quoted_amount INTEGER,
      status TEXT NOT NULL DEFAULT 'not_requested',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      order_number TEXT NOT NULL UNIQUE,
      project_id TEXT NOT NULL REFERENCES projects(id),
      budget_item_id TEXT REFERENCES budget_items(id),
      trade_category_id TEXT NOT NULL REFERENCES trade_categories(id),
      vendor_id TEXT NOT NULL REFERENCES vendors(id),
      rfq_id TEXT REFERENCES rfqs(id),
      title TEXT NOT NULL,
      order_amount INTEGER NOT NULL DEFAULT 0,
      order_date TEXT NOT NULL DEFAULT '',
      delivery_date TEXT NOT NULL DEFAULT '',
      payment_terms TEXT NOT NULL DEFAULT '月末締め翌月末払い',
      approval_status TEXT NOT NULL DEFAULT 'draft',
      approved_by_user_id TEXT REFERENCES users(id),
      approved_at TEXT,
      ack_received INTEGER NOT NULL DEFAULT 0,
      ack_received_date TEXT,
      work_status TEXT NOT NULL DEFAULT 'ordered',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      project_id TEXT REFERENCES projects(id),
      assignee_user_id TEXT REFERENCES users(id),
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '現場管理',
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'todo',
      due_date TEXT NOT NULL DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'manual',
      source_id TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      user_id TEXT REFERENCES users(id),
      user_name TEXT NOT NULL DEFAULT 'システム',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      summary TEXT NOT NULL,
      diff_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bank_accounts (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      bank_name TEXT NOT NULL,
      branch_name TEXT NOT NULL DEFAULT '',
      account_type TEXT NOT NULL DEFAULT '普通',
      current_balance INTEGER NOT NULL DEFAULT 0,
      safety_threshold INTEGER NOT NULL DEFAULT 10000000,
      as_of_date TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fixed_costs (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '管理費',
      monthly_amount INTEGER NOT NULL DEFAULT 0,
      pay_day INTEGER NOT NULL DEFAULT 25,
      active INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS cashflow_entries (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      entry_number TEXT NOT NULL,
      entry_type TEXT NOT NULL CHECK(entry_type IN ('inflow','outflow')),
      project_id TEXT REFERENCES projects(id),
      vendor_id TEXT REFERENCES vendors(id),
      purchase_order_id TEXT REFERENCES purchase_orders(id),
      change_order_id TEXT,
      counterparty_name TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      payment_terms TEXT NOT NULL DEFAULT '月末締め翌月末払い',
      billing_date TEXT NOT NULL DEFAULT '',
      planned_date TEXT NOT NULL DEFAULT '',
      actual_date TEXT,
      planned_amount INTEGER NOT NULL DEFAULT 0,
      actual_amount INTEGER,
      status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','billed','settled')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS change_orders (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      change_number TEXT NOT NULL UNIQUE,
      project_id TEXT NOT NULL REFERENCES projects(id),
      trade_category_id TEXT REFERENCES trade_categories(id),
      vendor_id TEXT REFERENCES vendors(id),
      title TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      source_channel TEXT NOT NULL DEFAULT '現場打合せ',
      status TEXT NOT NULL DEFAULT 'occurred',
      estimated_sales_amount INTEGER NOT NULL DEFAULT 0,
      approved_sales_amount INTEGER,
      estimated_cost_amount INTEGER NOT NULL DEFAULT 0,
      occurred_date TEXT NOT NULL DEFAULT '',
      approved_date TEXT,
      budget_synced INTEGER NOT NULL DEFAULT 0,
      invoice_synced INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS holidays (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      holiday_date TEXT NOT NULL,
      name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS schedule_items (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      project_id TEXT NOT NULL REFERENCES projects(id),
      trade_category_id TEXT REFERENCES trade_categories(id),
      vendor_id TEXT REFERENCES vendors(id),
      title TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      duration_days INTEGER NOT NULL DEFAULT 7,
      progress_rate INTEGER NOT NULL DEFAULT 0,
      man_days INTEGER NOT NULL DEFAULT 0,
      predecessor_id TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS field_documents (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      project_id TEXT NOT NULL REFERENCES projects(id),
      doc_type TEXT NOT NULL,
      doc_number TEXT NOT NULL,
      title TEXT NOT NULL,
      doc_date TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft',
      weather TEXT NOT NULL DEFAULT '',
      workers_count INTEGER NOT NULL DEFAULT 0,
      content_json TEXT NOT NULL DEFAULT '{}',
      notes TEXT NOT NULL DEFAULT '',
      created_by_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS meeting_notes (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      project_id TEXT NOT NULL REFERENCES projects(id),
      title TEXT NOT NULL,
      meeting_date TEXT NOT NULL DEFAULT '',
      source_tool TEXT NOT NULL DEFAULT 'Plaud Note',
      participants TEXT NOT NULL DEFAULT '',
      raw_transcript TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      decisions_json TEXT NOT NULL DEFAULT '[]',
      open_issues_json TEXT NOT NULL DEFAULT '[]',
      carried_over_json TEXT NOT NULL DEFAULT '[]',
      action_items_json TEXT NOT NULL DEFAULT '[]',
      change_candidates_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS unit_price_history (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      trade_category_id TEXT NOT NULL REFERENCES trade_categories(id),
      item_name TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT '式',
      unit_price INTEGER NOT NULL DEFAULT 0,
      vendor_name TEXT NOT NULL DEFAULT '',
      recorded_month TEXT NOT NULL DEFAULT '',
      project_type TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS construction_photos (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      project_id TEXT NOT NULL REFERENCES projects(id),
      trade_category_id TEXT REFERENCES trade_categories(id),
      location_name TEXT NOT NULL DEFAULT '',
      phase TEXT NOT NULL DEFAULT 'during' CHECK(phase IN ('before','during','after')),
      taken_at TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      ai_comment TEXT NOT NULL DEFAULT '',
      image_data TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_projects_org ON projects(organization_id, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_vendors_org ON vendors(organization_id, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_budget_project ON budget_items(project_id, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_rfqs_project ON rfqs(project_id, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_orders_project ON purchase_orders(project_id, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_tasks_org_due ON tasks(organization_id, status, due_date);
    CREATE INDEX IF NOT EXISTS idx_audit_org ON audit_logs(organization_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_cf_org_date ON cashflow_entries(organization_id, planned_date, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_co_org_status ON change_orders(organization_id, status, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_sched_project ON schedule_items(project_id, sort_order, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_docs_project ON field_documents(project_id, doc_type, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_photos_project ON construction_photos(project_id, deleted_at);
  `);
}

export function getDb(): DatabaseSync {
  if (!globalThis.__camelWorksDb) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const db = new DatabaseSync(DB_PATH);
    initializeSchema(db);
    const orgCount = db
      .prepare("SELECT COUNT(*) as count FROM organizations")
      .get() as { count: number } | undefined;
    if (!orgCount || Number(orgCount.count) === 0) {
      seedInitialData(db);
    }
    const bankCount = db
      .prepare("SELECT COUNT(*) as count FROM bank_accounts")
      .get() as { count: number } | undefined;
    if (!bankCount || Number(bankCount.count) === 0) {
      seedPhase2Data(db);
    }
    const schedCount = db
      .prepare("SELECT COUNT(*) as count FROM schedule_items")
      .get() as { count: number } | undefined;
    if (!schedCount || Number(schedCount.count) === 0) {
      seedPhase345Data(db);
    }
    globalThis.__camelWorksDb = db;
  }
  return globalThis.__camelWorksDb;
}

export function normalizeRow<T>(row: Record<string, unknown> | undefined): T | undefined {
  if (!row) return undefined;
  return Object.assign({}, row) as T;
}

export function queryAll<T = Record<string, unknown>>(
  sql: string,
  ...params: unknown[]
): T[] {
  const db = getDb();
  const rows = db.prepare(sql).all(...params);
  return rows.map((r) => Object.assign({}, r) as T);
}

export function queryOne<T = Record<string, unknown>>(
  sql: string,
  ...params: unknown[]
): T | undefined {
  const db = getDb();
  const row = db.prepare(sql).get(...params);
  return normalizeRow<T>(row);
}

export function execute(sql: string, ...params: unknown[]) {
  const db = getDb();
  return db.prepare(sql).run(...params);
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expected, "hex");
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}
