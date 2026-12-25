"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  CalendarClock,
  Download,
  History,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import { ROLE_LABELS, type AuditLog, type TradeCategory, type UserRole } from "@/lib/types";

interface TrashItem {
  entity_type: string;
  entity_label: string;
  id: string;
  name: string;
  deleted_at: string;
}

export default function SettingsPage() {
  const { user, orgUsers, showToast } = useApp();
  const [tab, setTab] = useState<"trades" | "audit" | "trash" | "saas">("trades");
  const [trades, setTrades] = useState<TradeCategory[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, lRes, trRes] = await Promise.all([
        fetch("/api/trades", { cache: "no-store" }),
        fetch("/api/audit-logs", { cache: "no-store" }),
        fetch("/api/trash", { cache: "no-store" }),
      ]);
      if (tRes.ok) setTrades((await tRes.json()).trades ?? []);
      if (lRes.ok) setLogs((await lRes.json()).logs ?? []);
      if (trRes.ok) setTrash((await trRes.json()).items ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) loadAll();
  }, [user, loadAll]);

  const updateTradeField = (id: string, field: keyof TradeCategory, value: number) => {
    setTrades((prev) => prev.map((t) => (t.id === id ? { ...t, [field]: value } : t)));
  };

  const saveTrade = async (trade: TradeCategory) => {
    const res = await fetch("/api/trades", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(trade),
    });
    if (res.ok) {
      showToast(`「${trade.name}」の自動逆算日数を保存しました`);
      loadAll();
    }
  };

  const restoreItem = async (item: TrashItem) => {
    const res = await fetch("/api/trash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity_type: item.entity_type, id: item.id }),
    });
    if (res.ok) {
      showToast(`${item.entity_label}「${item.name}」を復元しました`);
      loadAll();
    }
  };

  const downloadBackup = async () => {
    const res = await fetch("/api/backup", { cache: "no-store" });
    if (!res.ok) {
      showToast("バックアップ取得に失敗しました", "error");
      return;
    }
    const json = await res.json();
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `camel-works-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("全データの完全JSONバックアップをダウンロードしました");
  };

  return (
    <AppShell
      title="運用設定・監査ログ・ゴミ箱・SaaSバックアップ"
      subtitle="工種別逆算日数カスタマイズ、全操作監査履歴、誤削除復元、テナント権限・全データバックアップ"
    >
      <div className="mb-5 inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold shadow-xs">
        <button
          type="button"
          onClick={() => setTab("trades")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 ${
            tab === "trades" ? "bg-[#0F2540] text-white" : "text-slate-600"
          }`}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          工種別・自動逆算日数設定
        </button>
        <button
          type="button"
          onClick={() => setTab("audit")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 ${
            tab === "audit" ? "bg-[#0F2540] text-white" : "text-slate-600"
          }`}
        >
          <History className="h-3.5 w-3.5" />
          操作履歴・監査ログ（{logs.length}件）
        </button>
        <button
          type="button"
          onClick={() => setTab("trash")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 ${
            tab === "trash" ? "bg-[#0F2540] text-white" : "text-slate-600"
          }`}
        >
          <Trash2 className="h-3.5 w-3.5" />
          ゴミ箱・誤削除復元（{trash.length}件）
        </button>
        <button
          type="button"
          onClick={() => setTab("saas")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 ${
            tab === "saas" ? "bg-[#0F2540] text-white" : "text-slate-600"
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          SaaSテナント・権限・バックアップ
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          読み込み中...
        </div>
      ) : tab === "trades" ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
            施工開始日から何日前に各手配期限を設定するかを工種ごとに調整できます（例：鉄骨工事は製作リードタイムが長いため60日前〜設定）。
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="px-4 py-2.5">工種</th>
                  <th className="px-2 py-2.5 text-center">見積依頼(日前)</th>
                  <th className="px-2 py-2.5 text-center">回答期限(日前)</th>
                  <th className="px-2 py-2.5 text-center">業者決定(日前)</th>
                  <th className="px-2 py-2.5 text-center">発注期限(日前)</th>
                  <th className="px-2 py-2.5 text-center">施工前打合(日前)</th>
                  <th className="px-2 py-2.5 text-center">最終確認(日前)</th>
                  <th className="px-4 py-2.5 text-right">保存</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trades.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-[#0F2540]">
                      {t.code} {t.name}
                    </td>
                    {(
                      [
                        "rfq_days_before",
                        "quote_due_days_before",
                        "decision_days_before",
                        "order_due_days_before",
                        "pre_meeting_days_before",
                        "final_check_days_before",
                      ] as const
                    ).map((field) => (
                      <td key={field} className="px-2 py-2 text-center">
                        <input
                          type="number"
                          min={0}
                          max={180}
                          value={t[field]}
                          onChange={(e) => updateTradeField(t.id, field, Number(e.target.value))}
                          className="tabular-nums w-16 rounded border border-slate-300 px-2 py-1 text-center text-xs"
                        />
                      </td>
                    ))}
                    <td className="px-4 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => saveTrade(t)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#0F2540] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1B3B6F]"
                      >
                        <Save className="h-3 w-3" />
                        保存
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === "audit" ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="divide-y divide-slate-100 text-xs">
            {logs.length === 0 ? (
              <div className="p-8 text-center text-slate-500">操作履歴がありません。</div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          log.action === "APPROVE"
                            ? "bg-emerald-100 text-emerald-800"
                            : log.action === "DELETE"
                            ? "bg-rose-100 text-rose-700"
                            : log.action === "RESTORE"
                            ? "bg-sky-100 text-sky-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {log.action}
                      </span>
                      <span className="font-semibold text-slate-900">{log.summary}</span>
                    </div>
                  </div>
                  <div className="tabular-nums text-[11px] text-slate-500">
                    {log.user_name} ／ {log.created_at}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : tab === "trash" ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="divide-y divide-slate-100 text-xs">
            {trash.length === 0 ? (
              <div className="p-10 text-center text-slate-500">
                ゴミ箱は空です。誤って削除したデータはここからいつでも復元できます。
              </div>
            ) : (
              trash.map((item) => (
                <div
                  key={`${item.entity_type}_${item.id}`}
                  className="flex items-center justify-between px-5 py-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                        {item.entity_label}
                      </span>
                      <span className="font-bold text-slate-900">{item.name}</span>
                    </div>
                    <div className="tabular-nums mt-0.5 text-[11px] text-slate-500">
                      削除日時: {item.deleted_at}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => restoreItem(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    復元する
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs xl:col-span-6">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2540]">
              <ShieldCheck className="h-4 w-4 text-[#1B3B6F]" />
              マルチテナント分離・ユーザー権限一覧
            </div>
            <div className="mt-3 rounded-lg bg-slate-50 p-3 text-slate-700">
              <div>
                テナント組織名：<span className="font-bold text-[#0F2540]">{user?.organization_name}</span>
              </div>
              <div className="mt-1">
                テナントID：<code className="rounded bg-white px-1.5 py-0.5">{user?.organization_id}</code>（全テーブル `organization_id` 分離済・将来 Supabase RLS へそのまま移行可能）
              </div>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {orgUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-bold text-slate-900">{u.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {u.email} ／ {u.title}
                    </div>
                  </div>
                  <span className="rounded bg-[#0F2540]/10 px-2 py-0.5 text-[10px] font-bold text-[#0F2540]">
                    {ROLE_LABELS[u.role as UserRole] ?? u.role}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs xl:col-span-6">
            <div className="text-sm font-bold text-[#0F2540]">
              定期バックアップ・データ移行エクスポート
            </div>
            <p className="mt-2 leading-relaxed text-slate-600">
              案件・協力業者・実行予算・見積依頼・発注書・タスク・資金繰り・追加変更工事・工程表・現場帳票・AI議事録・監査ログの全データを1つの JSON バックアップファイルとしてダウンロードできます。
            </p>
            <button
              type="button"
              onClick={downloadBackup}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0F2540] px-4 py-2.5 font-semibold text-white hover:bg-[#1B3B6F]"
            >
              <Download className="h-4 w-4" />
              全データ完全バックアップ（JSON）をダウンロード
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
