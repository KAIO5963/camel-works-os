"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Camera,
  Printer,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import {
  getTodayJst,
  type ConstructionPhoto,
  type PhotoPhase,
  type Project,
  type TradeCategory,
} from "@/lib/types";

const PHASE_META: Record<PhotoPhase, { label: string; badge: string }> = {
  before: { label: "施工前", badge: "bg-slate-100 text-slate-700 border-slate-300" },
  during: { label: "施工中", badge: "bg-sky-50 text-sky-800 border-sky-200" },
  after: { label: "施工後", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

export default function PhotosPage() {
  const { user, showToast } = useApp();
  const [photos, setPhotos] = useState<ConstructionPhoto[]>([]);
  const [missing, setMissing] = useState<
    { project_code: string; project_name: string; trade_name: string; missing: PhotoPhase[] }[]
  >([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [trades, setTrades] = useState<TradeCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const [projectFilter, setProjectFilter] = useState("all");
  const [tradeFilter, setTradeFilter] = useState("all");
  const [phaseFilter, setPhaseFilter] = useState("all");
  const [ledgerMode, setLedgerMode] = useState(false);

  // Bulk upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    project_id: "prj_01",
    trade_category_id: "tr_08",
    location_name: "",
    phase: "during" as PhotoPhase,
    taken_at: getTodayJst(),
    caption: "",
  });
  const [selectedFiles, setSelectedFiles] = useState<{ name: string; dataUrl: string }[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (projectFilter !== "all") params.set("projectId", projectFilter);
      if (tradeFilter !== "all") params.set("tradeId", tradeFilter);
      if (phaseFilter !== "all") params.set("phase", phaseFilter);
      const [phRes, pRes, tRes] = await Promise.all([
        fetch(`/api/photos?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/trades", { cache: "no-store" }),
      ]);
      if (phRes.ok) {
        const d = await phRes.json();
        setPhotos(d.photos ?? []);
        setMissing(d.missingCandidates ?? []);
      }
      if (pRes.ok) setProjects((await pRes.json()).projects ?? []);
      if (tRes.ok) setTrades((await tRes.json()).trades ?? []);
    } finally {
      setLoading(false);
    }
  }, [projectFilter, tradeFilter, phaseFilter]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  const handleFilesChange = async (files: FileList | null) => {
    if (!files) return;
    const loaded: { name: string; dataUrl: string }[] = [];
    for (const f of Array.from(files).slice(0, 12)) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(f);
      });
      loaded.push({ name: f.name.replace(/\.[^.]+$/, ""), dataUrl });
    }
    setSelectedFiles(loaded);
  };

  const submitUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const batch =
      selectedFiles.length > 0
        ? selectedFiles.map((f) => ({
            ...uploadForm,
            caption: uploadForm.caption || f.name,
            image_data: f.dataUrl,
          }))
        : [
            {
              ...uploadForm,
              caption: uploadForm.caption || `${uploadForm.location_name || "現場"} 施工状況`,
              image_data: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
                `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#1b3b6f"/><text x="320" y="195" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="20" font-weight="bold">${uploadForm.location_name || "工事写真"}</text><text x="320" y="230" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-size="14">${uploadForm.taken_at} / ${PHASE_META[uploadForm.phase].label}</text></svg>`
              )}`,
            },
          ];

    const res = await fetch("/api/photos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photos: batch }),
    });
    const d = await res.json();
    if (res.ok) {
      setUploadOpen(false);
      setSelectedFiles([]);
      showToast(`工事写真 ${d.count} 枚を登録し、AIコメントを自動生成しました`);
      loadData();
    }
  };

  const handleDelete = async (ph: ConstructionPhoto) => {
    if (!confirm(`写真「${ph.caption}」をゴミ箱へ移動しますか？`)) return;
    await fetch(`/api/photos/${ph.id}`, { method: "DELETE" });
    showToast("写真をゴミ箱へ移動しました");
    loadData();
  };

  return (
    <AppShell
      title="工事写真管理・写真台帳自動作成"
      subtitle="一括アップロード・工種/箇所/施工前後分類・AIコメント自動生成・撮影不足検知・写真台帳PDF出力"
      actions={
        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLedgerMode(!ledgerMode)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
              ledgerMode
                ? "border-[#0F2540] bg-[#0F2540] text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            {ledgerMode ? "ギャラリー表示へ" : "工事写真台帳レイアウト"}
          </button>
          {ledgerMode && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Printer className="h-3.5 w-3.5" />
              写真台帳を印刷 / PDF保存
            </button>
          )}
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B3B6F]"
          >
            <Upload className="h-3.5 w-3.5" />
            写真を一括アップロード
          </button>
        </div>
      }
    >
      {/* Missing Photo Detector Banner */}
      {missing.length > 0 && (
        <div className="no-print mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            撮影不足候補を自動検出（施工前・施工中・施工後の抜け漏れチェック）
          </div>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {missing.map((m, idx) => (
              <span key={idx} className="rounded-md border border-amber-200 bg-white px-2.5 py-1 text-[11px]">
                <span className="font-bold text-[#0F2540]">{m.project_code}</span> {m.trade_name}：
                <span className="font-bold text-rose-600">
                  {m.missing.map((p) => PHASE_META[p].label).join("・")}が未撮影
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="no-print mb-5 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2540]"
        >
          <option value="all">すべての現場</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.project_code} {p.name}
            </option>
          ))}
        </select>
        <select
          value={tradeFilter}
          onChange={(e) => setTradeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
        >
          <option value="all">すべての工種</option>
          {trades.map((t) => (
            <option key={t.id} value={t.id}>
              {t.code} {t.name}
            </option>
          ))}
        </select>
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
          {(
            [
              ["all", "すべて"],
              ["before", "施工前"],
              ["during", "施工中"],
              ["after", "施工後"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setPhaseFilter(k)}
              className={`rounded-md px-2.5 py-1 ${
                phaseFilter === k ? "bg-[#0F2540] text-white" : "text-slate-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs font-semibold text-slate-500">{photos.length} 枚</span>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          読み込み中...
        </div>
      ) : ledgerMode ? (
        /* Print-Ready Construction Photo Ledger (工事写真台帳) */
        <div className="rounded-xl border border-slate-300 bg-white p-6 shadow-xs">
          <div className="mb-5 border-b-2 border-[#0F2540] pb-3">
            <h2 className="text-xl font-bold tracking-wider text-[#0F2540]">工 事 写 真 台 帳</h2>
            <p className="mt-1 text-xs text-slate-600">
              キャメルワークス株式会社 ／ 出力枚数：{photos.length} 枚
            </p>
          </div>
          <div className="space-y-4">
            {photos.map((ph, idx) => (
              <div
                key={ph.id}
                className="grid grid-cols-1 gap-4 break-inside-avoid rounded-lg border border-slate-300 p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ph.image_data}
                    alt={ph.caption}
                    className="h-48 w-full rounded border border-slate-200 object-cover"
                  />
                </div>
                <div className="sm:col-span-7">
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <tbody>
                      <tr>
                        <th className="w-24 border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-left">写真番号</th>
                        <td className="tabular-nums border border-slate-300 px-2.5 py-1.5 font-bold">
                          No.{String(idx + 1).padStart(3, "0")}（撮影日：{ph.taken_at}）
                        </td>
                      </tr>
                      <tr>
                        <th className="border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-left">工事名</th>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                          {ph.project_code} {ph.project_name}
                        </td>
                      </tr>
                      <tr>
                        <th className="border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-left">工種・区分</th>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {ph.trade_name || "—"} ／ {PHASE_META[ph.phase].label}
                        </td>
                      </tr>
                      <tr>
                        <th className="border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-left">施工箇所</th>
                        <td className="border border-slate-300 px-2.5 py-1.5">{ph.location_name}</td>
                      </tr>
                      <tr>
                        <th className="border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-left">状況説明</th>
                        <td className="border border-slate-300 px-2.5 py-1.5 leading-relaxed">
                          <div className="font-bold text-[#0F2540]">{ph.caption}</div>
                          <div className="mt-1 text-slate-700">{ph.ai_comment}</div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Visual Photo Gallery Grid */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {photos.map((ph) => (
            <div key={ph.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="relative h-48 bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ph.image_data}
                  alt={ph.caption}
                  className="h-full w-full object-cover"
                />
                <span
                  className={`absolute left-3 top-3 rounded border px-2 py-0.5 text-[10px] font-bold ${
                    PHASE_META[ph.phase].badge
                  }`}
                >
                  {PHASE_META[ph.phase].label}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(ph)}
                  className="no-print absolute right-2 top-2 rounded-md bg-white/90 p-1.5 text-slate-600 shadow hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="p-4 text-xs">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold text-[#1B3B6F]">{ph.trade_name || "一般"}</span>
                  <span className="tabular-nums">{ph.taken_at}</span>
                </div>
                <div className="mt-1 font-bold text-[#0F2540]">{ph.caption}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {ph.project_code} {ph.project_name} ／ {ph.location_name}
                </div>
                <div className="mt-2.5 rounded-lg bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-700">
                  <span className="inline-flex items-center gap-1 font-bold text-[#0F2540]">
                    <Sparkles className="h-3 w-3 text-[#1B3B6F]" />
                    AIコメント：
                  </span>
                  {ph.ai_comment}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bulk Upload Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2 font-bold text-[#0F2540]">
                <Camera className="h-5 w-5 text-[#1B3B6F]" />
                工事写真の一括アップロード（AIコメント自動生成）
              </div>
              <button type="button" onClick={() => setUploadOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={submitUpload} className="space-y-3.5 p-6 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">対象現場</label>
                <select
                  value={uploadForm.project_id}
                  onChange={(e) => setUploadForm({ ...uploadForm, project_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.project_code} {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">工種</label>
                  <select
                    value={uploadForm.trade_category_id}
                    onChange={(e) => setUploadForm({ ...uploadForm, trade_category_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {trades.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">施工フェーズ</label>
                  <select
                    value={uploadForm.phase}
                    onChange={(e) => setUploadForm({ ...uploadForm, phase: e.target.value as PhotoPhase })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="before">施工前</option>
                    <option value="during">施工中</option>
                    <option value="after">施工後</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">施工箇所</label>
                  <input
                    required
                    value={uploadForm.location_name}
                    onChange={(e) => setUploadForm({ ...uploadForm, location_name: e.target.value })}
                    placeholder="例：売場西側 壁LGS下地"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">撮影日</label>
                  <input
                    type="date"
                    value={uploadForm.taken_at}
                    onChange={(e) => setUploadForm({ ...uploadForm, taken_at: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  画像ファイル選択（複数一括可・未選択でもサンプル黒板写真で登録テスト可能）
                </label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleFilesChange(e.target.files)}
                  className="w-full rounded-lg border border-slate-300 p-2"
                />
                {selectedFiles.length > 0 && (
                  <div className="mt-1 font-semibold text-emerald-700">
                    {selectedFiles.length} 枚の画像を選択済
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F2540] px-5 py-2 font-semibold text-white hover:bg-[#1B3B6F]"
                >
                  アップロード＆AIコメント生成
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
