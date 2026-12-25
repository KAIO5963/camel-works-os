export type UserRole = "admin" | "manager" | "staff";

export interface SessionUser {
  id: string;
  organization_id: string;
  organization_name: string;
  email: string;
  name: string;
  role: UserRole;
  title: string;
}

export interface TradeCategory {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  sort_order: number;
  rfq_days_before: number;
  quote_due_days_before: number;
  decision_days_before: number;
  order_due_days_before: number;
  pre_meeting_days_before: number;
  final_check_days_before: number;
}

export type ProjectStatus =
  | "estimating"
  | "contracted"
  | "in_progress"
  | "completed"
  | "invoiced"
  | "lost";

export interface Project {
  id: string;
  organization_id: string;
  project_code: string;
  name: string;
  address: string;
  client_name: string;
  client_contact: string;
  designer_name: string;
  construction_type: string;
  status: ProjectStatus;
  start_date: string;
  end_date: string;
  contract_amount: number;
  manager_user_id: string | null;
  manager_name?: string;
  progress_rate: number;
  notes: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  // Computed aggregates
  initial_budget_total?: number;
  revised_budget_total?: number;
  ordered_total?: number;
  unordered_total?: number;
  billed_total?: number;
  paid_total?: number;
  forecast_cost?: number;
  forecast_profit?: number;
  forecast_margin?: number;
  budget_overrun?: number;
  open_tasks_count?: number;
}

export interface Vendor {
  id: string;
  organization_id: string;
  company_name: string;
  contact_name: string;
  phone: string;
  email: string;
  trades: string[];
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
  // Computed aggregates
  order_count?: number;
  total_ordered_amount?: number;
  rfq_count?: number;
  recent_quotes?: {
    project_name: string;
    trade_name: string;
    quoted_amount: number;
    work_start_date: string;
    status: string;
  }[];
}

export interface BudgetItem {
  id: string;
  organization_id: string;
  project_id: string;
  project_code?: string;
  project_name?: string;
  trade_category_id: string;
  trade_name?: string;
  trade_code?: string;
  item_name: string;
  contract_allocation: number;
  initial_budget: number;
  revised_budget: number;
  estimated_unordered: number;
  billed_amount: number;
  paid_amount: number;
  notes: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  // Computed from purchase_orders
  ordered_amount: number;
  forecast_cost: number;
  forecast_profit: number;
  forecast_margin: number;
  budget_overrun: number;
}

export type RfqStatus =
  | "not_requested"
  | "requested"
  | "quoted"
  | "selected"
  | "rejected";

export interface Rfq {
  id: string;
  organization_id: string;
  project_id: string;
  project_code?: string;
  project_name?: string;
  trade_category_id: string;
  trade_name?: string;
  vendor_id: string;
  vendor_name?: string;
  vendor_email?: string;
  vendor_contact?: string;
  vendor_payment_terms?: string;
  title: string;
  work_start_date: string;
  rfq_due_date: string;
  quote_due_date: string;
  decision_due_date: string;
  order_due_date: string;
  pre_meeting_date: string;
  final_check_date: string;
  quoted_amount: number | null;
  status: RfqStatus;
  notes: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  budget_target?: number;
  linked_order_id?: string | null;
}

export type OrderApprovalStatus = "draft" | "pending" | "approved" | "rejected";
export type OrderWorkStatus = "ordered" | "in_progress" | "completed" | "inspected";

export interface PurchaseOrder {
  id: string;
  organization_id: string;
  order_number: string;
  project_id: string;
  project_code?: string;
  project_name?: string;
  project_address?: string;
  budget_item_id: string | null;
  trade_category_id: string;
  trade_name?: string;
  vendor_id: string;
  vendor_name?: string;
  vendor_contact?: string;
  vendor_phone?: string;
  vendor_email?: string;
  vendor_invoice_number?: string;
  rfq_id: string | null;
  title: string;
  order_amount: number;
  order_date: string;
  delivery_date: string;
  payment_terms: string;
  approval_status: OrderApprovalStatus;
  approved_by_user_id: string | null;
  approved_by_name?: string | null;
  approved_at: string | null;
  ack_received: number;
  ack_received_date: string | null;
  work_status: OrderWorkStatus;
  notes: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "high" | "medium" | "low";

export interface Task {
  id: string;
  organization_id: string;
  project_id: string | null;
  project_code?: string | null;
  project_name?: string | null;
  assignee_user_id: string | null;
  assignee_name?: string | null;
  title: string;
  category: string;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string;
  source_type: string;
  source_id: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface AuditLog {
  id: string;
  organization_id: string;
  user_id: string | null;
  user_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  diff_json: string | null;
  created_at: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "代表取締役（管理者）",
  manager: "現場監督",
  staff: "施工事務・経理",
};

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; badgeClass: string }
> = {
  estimating: {
    label: "見積中",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  contracted: {
    label: "契約済・着工前",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  in_progress: {
    label: "施工中",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  completed: {
    label: "竣工",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  invoiced: {
    label: "請求完了",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
  },
  lost: {
    label: "失注",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export const RFQ_STATUS_META: Record<
  RfqStatus,
  { label: string; badgeClass: string }
> = {
  not_requested: {
    label: "依頼前",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  requested: {
    label: "見積依頼済",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  quoted: {
    label: "回答受領済",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  selected: {
    label: "業者採用",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  rejected: {
    label: "不採用",
    badgeClass: "bg-slate-100 text-slate-500 border-slate-200",
  },
};

export const ORDER_APPROVAL_META: Record<
  OrderApprovalStatus,
  { label: string; badgeClass: string }
> = {
  draft: {
    label: "下書き",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  pending: {
    label: "承認待ち",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  approved: {
    label: "承認済・発注済",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  rejected: {
    label: "差戻し",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export const ORDER_WORK_META: Record<
  OrderWorkStatus,
  { label: string; badgeClass: string }
> = {
  ordered: {
    label: "手配中",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  in_progress: {
    label: "施工中",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  completed: {
    label: "施工完了",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
  },
  inspected: {
    label: "検収済",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
};

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; badgeClass: string }
> = {
  todo: {
    label: "未着手",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  in_progress: {
    label: "進行中",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  done: {
    label: "完了",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
};

export const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; badgeClass: string }
> = {
  high: {
    label: "高",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
  medium: {
    label: "中",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  low: {
    label: "低",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export const TAX_RATE = 0.1;

export function applyTax(amount: number, includeTax: boolean): number {
  if (!Number.isFinite(amount)) return 0;
  return includeTax ? Math.floor(amount * (1 + TAX_RATE)) : Math.round(amount);
}

export function formatYen(
  amount: number | null | undefined,
  includeTax = false,
  showSymbol = true
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "—";
  }
  const value = applyTax(amount, includeTax);
  const formatted = Math.abs(value).toLocaleString("ja-JP");
  const sign = value < 0 ? "-" : "";
  return showSymbol ? `${sign}¥${formatted}` : `${sign}${formatted}`;
}

export function formatPercent(rate: number): string {
  if (!Number.isFinite(rate)) return "0.0%";
  return `${rate.toFixed(1)}%`;
}

export function subtractDays(dateStr: string, days: number): string {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export function getTodayJst(): string {
  const now = new Date();
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return jst.toISOString().slice(0, 10);
}

// =====================================================
// Phase 2: 経営管理（請求・支払・資金繰り・追加変更工事）
// =====================================================

export interface BankAccount {
  id: string;
  organization_id: string;
  bank_name: string;
  branch_name: string;
  account_type: string;
  current_balance: number;
  safety_threshold: number;
  as_of_date: string;
  updated_at: string;
}

export interface FixedCost {
  id: string;
  organization_id: string;
  name: string;
  category: string;
  monthly_amount: number;
  pay_day: number;
  active: number;
  notes: string;
}

export type CashflowEntryType = "inflow" | "outflow";
export type CashflowEntryStatus = "planned" | "billed" | "settled";

export interface CashflowEntry {
  id: string;
  organization_id: string;
  entry_number: string;
  entry_type: CashflowEntryType;
  project_id: string | null;
  project_code?: string | null;
  project_name?: string | null;
  project_client?: string | null;
  vendor_id: string | null;
  vendor_name?: string | null;
  vendor_invoice_number?: string | null;
  purchase_order_id: string | null;
  order_number?: string | null;
  change_order_id: string | null;
  counterparty_name: string;
  title: string;
  category: string;
  payment_terms: string;
  billing_date: string;
  planned_date: string;
  actual_date: string | null;
  planned_amount: number;
  actual_amount: number | null;
  status: CashflowEntryStatus;
  notes: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CashflowMonthlyRow {
  month: string; // YYYY-MM
  opening_balance: number;
  inflow_planned: number;
  inflow_actual: number;
  inflow_effective: number;
  outflow_planned: number;
  outflow_actual: number;
  outflow_effective: number;
  fixed_cost: number;
  net_cashflow: number;
  closing_balance: number;
  is_shortfall: boolean;
  is_below_safety: boolean;
}

export type ChangeOrderStatus =
  | "occurred"
  | "reviewing"
  | "rfq_sent"
  | "quoted"
  | "client_approved"
  | "ordered"
  | "work_done"
  | "invoiced"
  | "paid";

export const CHANGE_ORDER_STEPS: ChangeOrderStatus[] = [
  "occurred",
  "reviewing",
  "rfq_sent",
  "quoted",
  "client_approved",
  "ordered",
  "work_done",
  "invoiced",
  "paid",
];

export const CHANGE_ORDER_STATUS_META: Record<
  ChangeOrderStatus,
  { step: number; label: string; shortLabel: string; badgeClass: string }
> = {
  occurred: {
    step: 1,
    label: "1. 追加変更発生",
    shortLabel: "発生",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  reviewing: {
    step: 2,
    label: "2. 内容確認",
    shortLabel: "確認中",
    badgeClass: "bg-slate-100 text-slate-800 border-slate-300",
  },
  rfq_sent: {
    step: 3,
    label: "3. 見積依頼",
    shortLabel: "見積依頼",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  quoted: {
    step: 4,
    label: "4. 見積提出",
    shortLabel: "見積提出",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
  },
  client_approved: {
    step: 5,
    label: "5. 施主承認",
    shortLabel: "施主承認",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  ordered: {
    step: 6,
    label: "6. 発注",
    shortLabel: "発注済",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  work_done: {
    step: 7,
    label: "7. 施工完了",
    shortLabel: "施工完了",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
  },
  invoiced: {
    step: 8,
    label: "8. 請求",
    shortLabel: "請求済",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  paid: {
    step: 9,
    label: "9. 入金完了",
    shortLabel: "入金完了",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-300",
  },
};

export const CASHFLOW_STATUS_META: Record<
  CashflowEntryStatus,
  { label: string; badgeClass: string }
> = {
  planned: {
    label: "予定",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  billed: {
    label: "請求・確定済",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  settled: {
    label: "入出金済（実績）",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

export interface ChangeOrder {
  id: string;
  organization_id: string;
  change_number: string;
  project_id: string;
  project_code?: string;
  project_name?: string;
  project_client?: string;
  trade_category_id: string | null;
  trade_name?: string | null;
  vendor_id: string | null;
  vendor_name?: string | null;
  title: string;
  reason: string;
  source_channel: string;
  status: ChangeOrderStatus;
  estimated_sales_amount: number;
  approved_sales_amount: number | null;
  estimated_cost_amount: number;
  occurred_date: string;
  approved_date: string | null;
  budget_synced: number;
  invoice_synced: number;
  notes: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export function calcPaymentDueDate(baseDateStr: string, paymentTerms: string): string {
  const base = baseDateStr ? new Date(`${baseDateStr}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return getTodayJst();

  const year = base.getUTCFullYear();
  const month = base.getUTCMonth(); // 0-indexed
  const day = base.getUTCDate();

  // 20日締め翌月末払い
  if (paymentTerms.includes("20日締め")) {
    const closeMonth = day > 20 ? month + 1 : month;
    const payDate = new Date(Date.UTC(year, closeMonth + 2, 0)); // end of next month
    return payDate.toISOString().slice(0, 10);
  }
  // 月末締め翌々月10日払い
  if (paymentTerms.includes("翌々月10日")) {
    const payDate = new Date(Date.UTC(year, month + 2, 10));
    return payDate.toISOString().slice(0, 10);
  }
  // 月末締め翌々月末払い
  if (paymentTerms.includes("翌々月末")) {
    const payDate = new Date(Date.UTC(year, month + 3, 0));
    return payDate.toISOString().slice(0, 10);
  }
  // Default: 月末締め翌月末払い
  const payDate = new Date(Date.UTC(year, month + 2, 0));
  return payDate.toISOString().slice(0, 10);
}

// =====================================================
// Phase 3: 工程管理・現場帳票・リマインド自動化
// =====================================================

export interface ScheduleItem {
  id: string;
  organization_id: string;
  project_id: string;
  project_code?: string;
  project_name?: string;
  trade_category_id: string | null;
  trade_name?: string | null;
  vendor_id: string | null;
  vendor_name?: string | null;
  title: string;
  start_date: string;
  end_date: string;
  duration_days: number;
  progress_rate: number;
  man_days: number;
  predecessor_id: string | null;
  sort_order: number;
  notes: string;
  deleted_at: string | null;
}

export type FieldDocType =
  | "daily_report"
  | "weekly_report"
  | "rfi"
  | "checklist"
  | "safety_doc"
  | "handover_doc";

export interface FieldDocument {
  id: string;
  organization_id: string;
  project_id: string;
  project_code?: string;
  project_name?: string;
  doc_type: FieldDocType;
  doc_number: string;
  title: string;
  doc_date: string;
  status: string;
  weather: string;
  workers_count: number;
  content_json: string;
  notes: string;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// =====================================================
// Phase 4: AI議事録・見積抽出・請求照合・過去単価
// =====================================================

export interface ExtractedActionItem {
  id: string;
  title: string;
  assignee: string;
  due_date: string;
  approved: boolean;
  linked_task_id?: string | null;
}

export interface ExtractedChangeCandidate {
  id: string;
  title: string;
  reason: string;
  estimated_sales_amount: number;
  estimated_cost_amount: number;
  approved: boolean;
  linked_co_id?: string | null;
}

export interface MeetingNote {
  id: string;
  organization_id: string;
  project_id: string;
  project_code?: string;
  project_name?: string;
  title: string;
  meeting_date: string;
  source_tool: string;
  participants: string;
  raw_transcript: string;
  summary: string;
  decisions: string[];
  open_issues: string[];
  carried_over_issues: string[];
  action_items: ExtractedActionItem[];
  change_candidates: ExtractedChangeCandidate[];
  created_at: string;
  deleted_at: string | null;
}

export interface UnitPriceRecord {
  id: string;
  organization_id: string;
  trade_category_id: string;
  trade_name?: string;
  item_name: string;
  unit: string;
  unit_price: number;
  vendor_name: string;
  recorded_month: string;
  project_type: string;
}

// =====================================================
// Phase 5: 工事写真・写真台帳
// =====================================================

export type PhotoPhase = "before" | "during" | "after";

export interface ConstructionPhoto {
  id: string;
  organization_id: string;
  project_id: string;
  project_code?: string;
  project_name?: string;
  trade_category_id: string | null;
  trade_name?: string | null;
  location_name: string;
  phase: PhotoPhase;
  taken_at: string;
  caption: string;
  ai_comment: string;
  image_data: string;
  created_at: string;
  deleted_at: string | null;
}

export function addDays(dateStr: string, days: number): string {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function diffDays(startStr: string, endStr: string): number {
  const s = new Date(`${startStr}T00:00:00Z`);
  const e = new Date(`${endStr}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / (24 * 60 * 60 * 1000)) + 1);
}


