"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  Calculator,
  CheckCircle2,
  FileSearch,
  FileSpreadsheet,
  Mic,
  Ruler,
  Search,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  formatPercent,
  formatYen,
  getTodayJst,
  type MeetingNote,
  type Project,
  type UnitPriceRecord,
} from "@/lib/types";

const SAMPLE_TRANSCRIPT = `高橋「お疲れ様です、柏の葉店の現場打合せです。外壁シーリングの打合せ完了しました。」
田中様「ありがとうございます。バックヤードの搬入口に簡易庇とLED防犯灯を2台追加したいのですが、対応できますか？概算38万円くらいでしょうか？」
高橋「はい、鉄骨下地＋LED防犯灯で概算38万円（原価26万円見込）で12月26日までに正式見積を提出します。」
田中様「それと内装の長尺シート色サンプル、今週中に本社へ送付お願いします。」
高橋「承知しました。佐藤代表へも共有し、12月25日までにサンプルを発送手配します。」`;

const SAMPLE_QUOTE_CSV = `外部枠組足場（シート養生共）,950,㎡,1400,1330000
S造鉄骨製作・建方（Mグレード）,32,t,580000,18560000
外壁ALCパネル（t=100 施工共）,420,㎡,14500,6090000
間仕切LGS65＋PB12.5両面貼り,380,㎡,5200,1976000
店舗ベースLED照明器具（取付配線共）,64,台,24500,1568000`;

interface ParsedQuoteResult {
  lines: {
    id: string;
    item_name: string;
    trade_category_id: string;
    trade_name: string;
    quantity: number;
    unit: string;
    unit_price: number;
    amount: number;
    ref_unit_price: number | null;
    ref_item_name: string | null;
    diff_percent: number | null;
    anomaly: "none" | "high" | "low";
  }[];
  total_amount: number;
  anomaly_count: number;
  missing_trades: { trade_category_id: string; trade_name: string }[];
}

interface ForecastRow {
  id: string;
  project_code: string;
  name: string;
  contract_amount: number;
  progress_rate: number;
  revised_budget: number;
  ordered_total: number;
  unordered_total: number;
  co_pending_cost: number;
  eac_cost: number;
  eac_profit: number;
  eac_margin: number;
  budget_burn_rate: number;
  risk_level: "high" | "medium" | "low";
}

export default function AiHubPage() {
  const { user, includeTax, showToast } = useApp();
  const [tab, setTab] = useState<"meetings" | "quote" | "invoice" | "takeoff" | "search">("meetings");

  const [projects, setProjects] = useState<Project[]>([]);
  const [meetings, setMeetings] = useState<MeetingNote[]>([]);
  const [unitPrices, setUnitPrices] = useState<UnitPriceRecord[]>([]);
  const [forecasts, setForecasts] = useState<ForecastRow[]>([]);

  // Tab 1: Meeting form
  const [mtgForm, setMtgForm] = useState({
    project_id: "prj_01",
    title: "",
    meeting_date: getTodayJst(),
    source_tool: "Plaud Note",
    participants: "",
    raw_transcript: "",
  });

  // Tab 2: Quote AI
  const [quoteProjectId, setQuoteProjectId] = useState("prj_04");
  const [quoteProjectType, setQuoteProjectType] = useState("S造店舗新築");
  const [quoteText, setQuoteText] = useState(SAMPLE_QUOTE_CSV);
  const [quoteResult, setQuoteResult] = useState<ParsedQuoteResult | null>(null);

  // Tab 3: Invoice Matcher
  const [invProjectId, setInvProjectId] = useState("prj_01");
  const [invVendor, setInvVendor] = useState("関東外装");
  const [invAmount, setInvAmount] = useState("11200000");
  const [matchResult, setMatchResult] = useState<{
    summary: string;
    matches: {
      id: string;
      order_number: string;
      project_name: string;
      vendor_name: string;
      title: string;
      order_amount: number;
      invoice_amount: number;
      diff: number;
      verdict: string;
    }[];
  } | null>(null);

  // Tab 4: Drawing Quantity Takeoff Calculator
  const [takeoff, setTakeoff] = useState({
    project_id: "prj_04",
    floorArea: "280",
    ceilingHeight: "3.2",
    wallLength: "96",
    openingsArea: "24",
    steelRatioKg: "48",
  });

  // Tab 5: Global Cross-Search
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<
    { type: string; title: string; subtitle: string; snippet: string; href: string }[]
  >([]);

  const loadBase = useCallback(async () => {
    const [pRes, mRes, tRes] = await Promise.all([
      fetch("/api/projects", { cache: "no-store" }),
      fetch("/api/ai/meetings", { cache: "no-store" }),
      fetch("/api/ai/tools?mode=cost_forecast", { cache: "no-store" }),
    ]);
    if (pRes.ok) setProjects((await pRes.json()).projects ?? []);
    if (mRes.ok) setMeetings((await mRes.json()).meetings ?? []);
    if (tRes.ok) {
      const td = await tRes.json();
      setUnitPrices(td.unitPrices ?? []);
      setForecasts(td.forecasts ?? []);
    }
  }, []);

  useEffect(() => {
    if (user) loadBase();
  }, [user, loadBase]);

  // Tab 1 Handlers
  const submitMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/ai/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mtgForm),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "解析に失敗しました", "error");
      return;
    }
    setMtgForm({ ...mtgForm, title: "", raw_transcript: "" });
    showToast(
      `AI議事録を作成しました（前回未決 ${d.carriedOverCount} 件引継ぎ／タスク・追加工事候補を抽出）`
    );
    loadBase();
  };

  const approveExtraction = async (
    meetingId: string,
    kind: "task" | "change_order",
    itemId: string
  ) => {
    const res = await fetch(`/api/ai/meetings/${meetingId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, item_id: itemId }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(
        kind === "task"
          ? "人間承認完了：タスク管理へ正式登録しました"
          : `人間承認完了：追加変更工事 ${d.change_number} を起票しました`
      );
      loadBase();
    }
  };

  // Tab 2 Handlers
  const runQuoteAnalysis = async () => {
    const res = await fetch("/api/ai/tools", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "parse_quote",
        raw_text: quoteText,
        project_type: quoteProjectType,
      }),
    });
    if (res.ok) {
      setQuoteResult(await res.json());
      showToast("見積明細を抽出し過去単価DBと照合しました");
    }
  };

  const commitQuoteToBudget = async () => {
    if (!quoteResult) return;
    if (!confirm(`抽出された ${quoteResult.lines.length} 明細を人間承認のうえ実行予算へ転記しますか？`)) return;
    const res = await fetch("/api/ai/tools", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "commit_quote_to_budget",
        project_id: quoteProjectId,
        lines: quoteResult.lines,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(`実行予算へ ${d.inserted} 明細を転記しました`);
    }
  };

  // Tab 3 Handler
  const runInvoiceMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/ai/tools", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "match_invoice",
        project_id: invProjectId,
        vendor_name: invVendor,
        invoice_amount: invAmount,
      }),
    });
    if (res.ok) {
      setMatchResult(await res.json());
    }
  };

  // Tab 4 Takeoff computed quantities
  const area = Number(takeoff.floorArea) || 0;
  const h = Number(takeoff.ceilingHeight) || 0;
  const wallLen = Number(takeoff.wallLength) || 0;
  const openArea = Number(takeoff.openingsArea) || 0;
  const netWallArea = Math.max(0, Math.round(wallLen * h - openArea));
  const pbBoardsCount = Math.ceil((netWallArea * 2 * 1.1) / 1.65); // 910x1820mm 両面・ロス10%
  const steelTons = Number(((area * (Number(takeoff.steelRatioKg) || 0)) / 1000).toFixed(1));
  const takeoffLines = [
    { item_name: `床長尺塩ビシート貼（拾い ${area}㎡）`, trade_category_id: "tr_08", quantity: area, unit: "㎡", unit_price: 4200, amount: Math.round(area * 4200) },
    { item_name: `間仕切LGS65＋PB12.5両面（拾い ${netWallArea}㎡ / PB約${pbBoardsCount}枚）`, trade_category_id: "tr_08", quantity: netWallArea, unit: "㎡", unit_price: 5400, amount: Math.round(netWallArea * 5400) },
    { item_name: `内壁EP塗装仕上（拾い ${netWallArea}㎡）`, trade_category_id: "tr_09", quantity: netWallArea, unit: "㎡", unit_price: 1950, amount: Math.round(netWallArea * 1950) },
    { item_name: `S造鉄骨概算（${takeoff.steelRatioKg}kg/㎡ × ${area}㎡ = ${steelTons}t）`, trade_category_id: "tr_04", quantity: steelTons, unit: "t", unit_price: 465000, amount: Math.round(steelTons * 465000) },
  ];

  const commitTakeoffToBudget = async () => {
    const res = await fetch("/api/ai/tools", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "commit_quote_to_budget",
        project_id: takeoff.project_id,
        lines: takeoffLines,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(`図面拾い積算 ${d.inserted} 工種を実行予算へ転記しました`);
    }
  };

  // Tab 5 Search
  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQ.trim()) return;
    const res = await fetch(`/api/ai/tools?mode=search&q=${encodeURIComponent(searchQ.trim())}`);
    if (res.ok) {
      setSearchResults((await res.json()).results ?? []);
    }
  };

  return (
    <AppShell
      title="AI 業務自動化ハブ（議事録・見積・照合・数量拾い・原価予測）"
      subtitle="AI抽出結果はすべて人間の修正・承認ゲートを経て本体データへ安全に反映されます"
    >
      {/* Tabs */}
      <div className="mb-5 inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold shadow-xs">
        {[
          { key: "meetings", label: "AI議事録・Plaud音声連携", icon: Mic },
          { key: "quote", label: "見積AI読取・異常単価/漏れ検知", icon: FileSpreadsheet },
          { key: "invoice", label: "請求書×発注書 自動照合", icon: FileSearch },
          { key: "takeoff", label: "図面数量拾い＆原価予測(EAC)", icon: Ruler },
          { key: "search", label: "過去資料・全社横断検索", icon: Search },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 transition ${
                tab === t.key ? "bg-[#0F2540] text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: AI Meeting Notes (Plaud) */}
      {tab === "meetings" && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <form
            onSubmit={submitMeeting}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs xl:col-span-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[#0F2540]">
                <Bot className="h-4 w-4 text-[#1B3B6F]" />
                Plaud / 音声文字起こし取込み＆AI構造化
              </div>
              <button
                type="button"
                onClick={() =>
                  setMtgForm({
                    ...mtgForm,
                    title: "柏の葉店 現場打合せ（Plaud録音デモ）",
                    participants: "施主: 田中様 / 当社: 高橋",
                    raw_transcript: SAMPLE_TRANSCRIPT,
                  })
                }
                className="font-semibold text-[#1B3B6F] hover:underline"
              >
                サンプル文字起こし挿入
              </button>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">対象現場</label>
              <select
                value={mtgForm.project_id}
                onChange={(e) => setMtgForm({ ...mtgForm, project_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_code} {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">打合せタイトル</label>
                <input
                  required
                  value={mtgForm.title}
                  onChange={(e) => setMtgForm({ ...mtgForm, title: e.target.value })}
                  placeholder="例：第5回現場定例"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">録音ソース</label>
                <select
                  value={mtgForm.source_tool}
                  onChange={(e) => setMtgForm({ ...mtgForm, source_tool: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="Plaud Note">Plaud Note（対面/通話）</option>
                  <option value="電話録音">電話録音文字起こし</option>
                  <option value="手入力メモ">現場メモ</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                文字起こしテキスト（決定・未決・タスク・追加工事候補を自動抽出）
              </label>
              <textarea
                required
                rows={8}
                value={mtgForm.raw_transcript}
                onChange={(e) => setMtgForm({ ...mtgForm, raw_transcript: e.target.value })}
                placeholder="Plaudから出力された文字起こしテキストを貼り付け..."
                className="w-full rounded-lg border border-slate-300 p-3 leading-relaxed"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F2540] py-2.5 font-semibold text-white hover:bg-[#1B3B6F]"
            >
              <Sparkles className="h-4 w-4" />
              AI議事録を生成（前回未完了事項を自動引継ぎ）
            </button>
          </form>

          <div className="space-y-4 xl:col-span-7">
            {meetings.map((m) => (
              <div key={m.id} className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#0F2540] px-2 py-0.5 text-[10px] font-bold text-white">
                      {m.source_tool}
                    </span>
                    <span className="font-bold text-[#0F2540]">{m.title}</span>
                  </div>
                  <span className="tabular-nums text-[11px] text-slate-500">
                    {m.meeting_date} ／ {m.project_code} {m.project_name}
                  </span>
                </div>
                <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-slate-700">{m.summary}</p>

                {m.carried_over_issues.length > 0 && (
                  <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] text-amber-900">
                    <div className="font-bold">前回議事録からの未完了引継ぎ</div>
                    {m.carried_over_issues.map((c, i) => (
                      <div key={i}>• {c}</div>
                    ))}
                  </div>
                )}

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="font-bold text-[#0F2540]">抽出タスク候補（承認でタスク登録）</div>
                    <div className="mt-2 space-y-2">
                      {m.action_items.map((a) => (
                        <div key={a.id} className="flex items-start justify-between gap-2 rounded bg-slate-50 p-2">
                          <div>
                            <div className="font-semibold text-slate-800">{a.title}</div>
                            <div className="tabular-nums text-[10px] text-slate-500">
                              担当: {a.assignee} ／ 期限: {a.due_date}
                            </div>
                          </div>
                          {a.approved ? (
                            <span className="shrink-0 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              承認登録済
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => approveExtraction(m.id, "task", a.id)}
                              className="shrink-0 rounded bg-[#0F2540] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#1B3B6F]"
                            >
                              承認→登録
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-rose-200 bg-rose-50/30 p-3">
                    <div className="font-bold text-rose-800">追加工事候補（承認で追加変更起票）</div>
                    <div className="mt-2 space-y-2">
                      {m.change_candidates.length === 0 ? (
                        <div className="text-slate-500">追加工事候補なし</div>
                      ) : (
                        m.change_candidates.map((c) => (
                          <div key={c.id} className="flex items-start justify-between gap-2 rounded bg-white p-2 shadow-2xs">
                            <div>
                              <div className="font-semibold text-slate-900">{c.title}</div>
                              <div className="tabular-nums text-[10px] text-slate-600">
                                見込売上 {formatYen(c.estimated_sales_amount, includeTax)} ／ 原価{" "}
                                {formatYen(c.estimated_cost_amount, includeTax)}
                              </div>
                            </div>
                            {c.approved ? (
                              <span className="shrink-0 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                起票済
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => approveExtraction(m.id, "change_order", c.id)}
                                className="shrink-0 rounded bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-700"
                              >
                                承認→起票
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <details className="mt-2.5 text-[11px] text-slate-500">
                  <summary className="cursor-pointer font-semibold text-[#1B3B6F]">
                    元音声文字起こし原文を表示
                  </summary>
                  <pre className="mt-1.5 whitespace-pre-wrap rounded bg-slate-50 p-2.5 font-sans text-slate-700">
                    {m.raw_transcript}
                  </pre>
                </details>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Quote AI Extraction + Unit Price Anomaly & Missing Trade Detection */}
      {tab === "quote" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs xl:col-span-5">
              <div className="font-bold text-[#0F2540]">
                見積明細テキスト / CSV 取込み（AI工種自動分類＋過去単価比較）
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={quoteProjectId}
                  onChange={(e) => setQuoteProjectId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      転記先: {p.project_code} {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={quoteProjectType}
                  onChange={(e) => setQuoteProjectType(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                >
                  <option value="S造店舗新築">標準チェック：S造店舗新築</option>
                  <option value="店舗内装改修">標準チェック：店舗内装改修</option>
                </select>
              </div>
              <textarea
                rows={7}
                value={quoteText}
                onChange={(e) => setQuoteText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs"
              />
              <button
                type="button"
                onClick={runQuoteAnalysis}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F2540] py-2.5 font-semibold text-white hover:bg-[#1B3B6F]"
              >
                <Sparkles className="h-4 w-4" />
                AI見積抽出・異常単価＆見積漏れをチェック
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs xl:col-span-7">
              {!quoteResult ? (
                <div className="p-8 text-center text-slate-500">
                  左側の「AI見積抽出・異常単価＆見積漏れをチェック」を押すと、過去単価DB（{unitPrices.length}件）と照合した解析結果を表示します。
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-[#0F2540]">
                        抽出合計: {formatYen(quoteResult.total_amount, includeTax)}
                      </span>
                      {quoteResult.anomaly_count > 0 && (
                        <span className="rounded bg-rose-100 px-2 py-0.5 font-bold text-rose-700">
                          異常単価 {quoteResult.anomaly_count} 件検知
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={commitQuoteToBudget}
                      className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-700"
                    >
                      承認して実行予算へ一括転記
                    </button>
                  </div>

                  {quoteResult.missing_trades.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        見積漏れ候補（{quoteProjectType}の標準工種で未計上）
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {quoteResult.missing_trades.map((mt) => (
                          <span key={mt.trade_category_id} className="rounded bg-white px-2 py-0.5 font-semibold">
                            {mt.trade_name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px]">
                          <th className="px-2.5 py-2">自動分類工種 / 明細</th>
                          <th className="px-2 py-2 text-right">数量</th>
                          <th className="px-2 py-2 text-right">見積単価</th>
                          <th className="px-2 py-2 text-right">過去実績単価</th>
                          <th className="px-2 py-2 text-right">金額</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {quoteResult.lines.map((l) => (
                          <tr key={l.id} className={l.anomaly !== "none" ? "bg-rose-50/70" : ""}>
                            <td className="px-2.5 py-2">
                              <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] font-bold text-[#0F2540]">
                                {l.trade_name}
                              </span>
                              <div className="mt-0.5 font-semibold">{l.item_name}</div>
                            </td>
                            <td className="tabular-nums px-2 py-2 text-right">
                              {l.quantity} {l.unit}
                            </td>
                            <td className="tabular-nums px-2 py-2 text-right font-bold">
                              {formatYen(l.unit_price, false)}
                              {l.anomaly === "high" && (
                                <div className="text-[10px] font-bold text-rose-600">
                                  高値警戒 (+{l.diff_percent?.toFixed(0)}%)
                                </div>
                              )}
                            </td>
                            <td className="tabular-nums px-2 py-2 text-right text-slate-500">
                              {l.ref_unit_price ? formatYen(l.ref_unit_price, false) : "—"}
                            </td>
                            <td className="tabular-nums px-2 py-2 text-right font-bold text-[#0F2540]">
                              {formatYen(l.amount, includeTax)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Invoice vs Purchase Order Auto-Matcher */}
      {tab === "invoice" && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <form
            onSubmit={runInvoiceMatch}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs xl:col-span-5"
          >
            <div className="font-bold text-[#0F2540]">受領請求書 × 承認済発注書 自動照合</div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">対象現場</label>
              <select
                value={invProjectId}
                onChange={(e) => setInvProjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="all">全現場から自動検索</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_code} {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">請求元 協力業者名</label>
              <input
                required
                value={invVendor}
                onChange={(e) => setInvVendor(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">請求金額（税抜・円）</label>
              <input
                required
                type="number"
                value={invAmount}
                onChange={(e) => setInvAmount(e.target.value)}
                className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2 font-bold"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#0F2540] py-2.5 font-semibold text-white hover:bg-[#1B3B6F]"
            >
              発注書データベースと自動照合
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs xl:col-span-7">
            {!matchResult ? (
              <div className="p-8 text-center text-slate-500">
                協力業者から届いた請求書の金額・業者名を入力して照合すると、発注額との一致・超過・無発注施工を自動判定します。
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-lg bg-slate-50 p-3 font-bold text-[#0F2540]">
                  照合判定：{matchResult.summary}
                </div>
                {matchResult.matches.map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3.5">
                    <div>
                      <div className="font-bold text-slate-900">
                        {m.order_number} {m.vendor_name}
                      </div>
                      <div className="text-slate-600">{m.project_name} ／ {m.title}</div>
                    </div>
                    <div className="text-right">
                      <div className="tabular-nums font-bold">
                        発注 {formatYen(m.order_amount, includeTax)} vs 請求 {formatYen(m.invoice_amount, includeTax)}
                      </div>
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
                          m.verdict === "exact_match"
                            ? "bg-emerald-100 text-emerald-800"
                            : m.verdict === "over_billed"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {m.verdict === "exact_match"
                          ? "金額完全一致（支払OK）"
                          : m.verdict === "over_billed"
                          ? `発注超過 (+${formatYen(m.diff, includeTax)}) 要確認`
                          : m.verdict === "unapproved_po"
                          ? "発注書が未承認です"
                          : `出来高・分割請求 (残 ${formatYen(-m.diff, includeTax)})`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Drawing Quantity Takeoff + AI Cost Forecast (EAC) */}
      {tab === "takeoff" && (
        <div className="space-y-6">
          {/* Drawing Quantity Takeoff Calculator */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F2540]">
                <Ruler className="h-4 w-4 text-[#1B3B6F]" />
                PDF図面 数量拾い・概算積算支援（S造・店舗内装向け）
              </div>
              <button
                type="button"
                onClick={commitTakeoffToBudget}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-1.5 font-semibold text-white hover:bg-[#1B3B6F]"
              >
                <Calculator className="h-3.5 w-3.5" />
                拾い結果を実行予算へ転記
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              <div className="col-span-2">
                <label className="mb-1 block font-semibold text-slate-600">転記先現場</label>
                <select
                  value={takeoff.project_id}
                  onChange={(e) => setTakeoff({ ...takeoff, project_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.project_code} {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">延床面積 (㎡)</label>
                <input
                  type="number"
                  value={takeoff.floorArea}
                  onChange={(e) => setTakeoff({ ...takeoff, floorArea: e.target.value })}
                  className="tabular-nums w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">天井高 (m)</label>
                <input
                  type="number"
                  step="0.1"
                  value={takeoff.ceilingHeight}
                  onChange={(e) => setTakeoff({ ...takeoff, ceilingHeight: e.target.value })}
                  className="tabular-nums w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">壁総延長 (m)</label>
                <input
                  type="number"
                  value={takeoff.wallLength}
                  onChange={(e) => setTakeoff({ ...takeoff, wallLength: e.target.value })}
                  className="tabular-nums w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">鉄骨原単位 (kg/㎡)</label>
                <input
                  type="number"
                  value={takeoff.steelRatioKg}
                  onChange={(e) => setTakeoff({ ...takeoff, steelRatioKg: e.target.value })}
                  className="tabular-nums w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              {takeoffLines.map((tl, idx) => (
                <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-semibold text-slate-800">{tl.item_name}</div>
                  <div className="tabular-nums mt-1 text-base font-bold text-[#0F2540]">
                    {formatYen(tl.amount, includeTax)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* AI Risk-Adjusted Cost Forecast (EAC) */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5 text-sm font-bold text-[#0F2540]">
              <TrendingUp className="h-4 w-4 text-[#1B3B6F]" />
              現場別 AI 最終原価予測（EAC・未承認追加工事＆未発注リスク3%織込）
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                    <th className="px-4 py-2.5">現場</th>
                    <th className="px-3 py-2.5 text-right">予算消化率</th>
                    <th className="px-3 py-2.5 text-right">未承認追加原価</th>
                    <th className="px-3 py-2.5 text-right">リスク織込最終原価(EAC)</th>
                    <th className="px-3 py-2.5 text-right">予測粗利（率）</th>
                    <th className="px-4 py-2.5 text-center">リスク評価</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {forecasts.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-bold text-[#0F2540]">
                        {f.project_code} {f.name}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right">
                        {formatPercent(f.budget_burn_rate)}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right text-amber-800">
                        {formatYen(f.co_pending_cost, includeTax)}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right font-bold text-slate-900">
                        {formatYen(f.eac_cost, includeTax)}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right font-bold text-emerald-700">
                        {formatYen(f.eac_profit, includeTax)} ({formatPercent(f.eac_margin)})
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            f.risk_level === "high"
                              ? "bg-rose-100 text-rose-700"
                              : f.risk_level === "medium"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {f.risk_level === "high" ? "要対策" : f.risk_level === "medium" ? "注意" : "健全"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Global Cross-Search */}
      {tab === "search" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <form onSubmit={runSearch} className="flex gap-2">
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="キーワードで全社横断検索（例：排水、ALC、鉄骨、照明、東葛、キュービクル）..."
              className="flex-1 rounded-lg border border-slate-300 px-4 py-2.5 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
            >
              <Search className="h-4 w-4" />
              横断検索
            </button>
          </form>
          <div className="mt-4 divide-y divide-slate-100 text-xs">
            {searchResults.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                案件・AI議事録・追加変更工事・協力業者・過去単価DB・現場帳票をまとめて横断検索できます。
              </div>
            ) : (
              searchResults.map((r, i) => (
                <Link
                  key={i}
                  href={r.href}
                  className="block py-3 transition hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#0F2540]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#0F2540]">
                      {r.type}
                    </span>
                    <span className="font-bold text-slate-900">{r.title}</span>
                    <span className="text-[11px] text-slate-400">{r.subtitle}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-slate-600">{r.snippet}</p>
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
