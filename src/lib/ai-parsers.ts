import type {
  ExtractedActionItem,
  ExtractedChangeCandidate,
  UnitPriceRecord,
} from "./types";
import { addDays, getTodayJst } from "./types";

function parseJapaneseYenFromText(text: string): number {
  const manMatch = text.match(/(\d+(?:\.\d+)?)\s*万\s*円?/);
  if (manMatch) {
    return Math.round(parseFloat(manMatch[1]) * 10000);
  }
  const yenMatch = text.match(/(\d{1,3}(?:,\d{3})+|\d{4,})\s*円/);
  if (yenMatch) {
    return parseInt(yenMatch[1].replace(/,/g, ""), 10);
  }
  return 0;
}

function parseDateFromText(text: string): string {
  const today = getTodayJst();
  const ymd = text.match(/(202\d)[\/\-年](\d{1,2})[\/\-月](\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
  }
  const md = text.match(/(\d{1,2})[\/月](\d{1,2})日?/);
  if (md) {
    const m = Number(md[1]);
    const y = m <= 5 ? 2027 : 2026;
    return `${y}-${String(m).padStart(2, "0")}-${String(Number(md[2])).padStart(2, "0")}`;
  }
  if (text.includes("明日")) return addDays(today, 1);
  if (text.includes("今週")) return addDays(today, 3);
  if (text.includes("来週")) return addDays(today, 7);
  return addDays(today, 5);
}

export function extractMeetingInsights(transcript: string, defaultAssignee = "高橋 翔太") {
  const sentences = transcript
    .split(/[。\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);

  const decisions: string[] = [];
  const openIssues: string[] = [];
  const actionItems: ExtractedActionItem[] = [];
  const changeCandidates: ExtractedChangeCandidate[] = [];

  sentences.forEach((line, idx) => {
    // Decisions
    if (/(完了|決定|合意|了承|OK|承認|確定|問題なし)/.test(line) && !/(検討|未定|確認お願い)/.test(line)) {
      decisions.push(line.replace(/^[^「]+「|」$/g, "").slice(0, 110));
    }

    // Open issues
    if (/(検討|未定|調整|確認要|どうするか|次第|待ち)/.test(line)) {
      openIssues.push(line.replace(/^[^「]+「|」$/g, "").slice(0, 110));
    }

    // Action items (tasks)
    if (/(までに|お願い|手配|確認|提出|申請|送付|連絡)/.test(line)) {
      const assigneeMatch = line.match(/(佐藤|高橋|鈴木)/);
      const assignee = assigneeMatch
        ? assigneeMatch[1] === "佐藤"
          ? "佐藤 健一"
          : assigneeMatch[1] === "鈴木"
          ? "鈴木 美咲"
          : "高橋 翔太"
        : defaultAssignee;
      actionItems.push({
        id: `act_${Date.now()}_${idx}`,
        title: line.replace(/^[^「]+「|」$/g, "").slice(0, 72),
        assignee,
        due_date: parseDateFromText(line),
        approved: false,
        linked_task_id: null,
      });
    }

    // Change order candidates
    if (/(追加|変更|増設|延長|別途|追加工事|腐食|やり直し|仕様変更)/.test(line)) {
      const sales = parseJapaneseYenFromText(line) || 350000;
      const cost = Math.round(sales * 0.72);
      changeCandidates.push({
        id: `chg_${Date.now()}_${idx}`,
        title: line.replace(/^[^「]+「|」$/g, "").slice(0, 68),
        reason: "議事録・音声文字起こしからAI自動抽出",
        estimated_sales_amount: sales,
        estimated_cost_amount: cost,
        approved: false,
        linked_co_id: null,
      });
    }
  });

  const summary =
    sentences.length > 0
      ? `全${sentences.length}発言を解析：決定事項${decisions.length}件・タスク候補${actionItems.length}件・追加変更工事候補${changeCandidates.length}件を抽出しました。`
      : "議事録テキストを解析しました。";

  return {
    summary,
    decisions: decisions.slice(0, 6),
    openIssues: openIssues.slice(0, 6),
    actionItems: actionItems.slice(0, 6),
    changeCandidates: changeCandidates.slice(0, 4),
  };
}

const TRADE_KEYWORDS: { tradeId: string; tradeName: string; keywords: string[] }[] = [
  { tradeId: "tr_01", tradeName: "仮設工事", keywords: ["足場", "仮設", "仮囲い", "養生", "解体", "産廃"] },
  { tradeId: "tr_02", tradeName: "土工・地業工事", keywords: ["土工", "掘削", "砕石", "杭", "残土", "地業"] },
  { tradeId: "tr_03", tradeName: "基礎・コンクリート工事", keywords: ["基礎", "コンクリート", "生コン", "配筋", "土間", "型枠"] },
  { tradeId: "tr_04", tradeName: "鉄骨工事", keywords: ["鉄骨", "建方", "ボルト", "デッキ", "S造"] },
  { tradeId: "tr_05", tradeName: "屋根・外壁工事", keywords: ["屋根", "折板", "外壁", "ALC", "サイディング", "板金"] },
  { tradeId: "tr_06", tradeName: "金属・建具工事", keywords: ["建具", "サッシ", "ドア", "シャッター", "ガラス", "什器", "金物"] },
  { tradeId: "tr_07", tradeName: "防水・シーリング工事", keywords: ["防水", "シーリング", "コーキング", "塗膜"] },
  { tradeId: "tr_08", tradeName: "内装仕上工事（LGS・PB・床）", keywords: ["内装", "LGS", "PB", "ボード", "クロス", "床", "長尺", "シート", "天井"] },
  { tradeId: "tr_09", tradeName: "塗装工事", keywords: ["塗装", "EP", "吹付", "錆止め"] },
  { tradeId: "tr_10", tradeName: "タイル・左官工事", keywords: ["タイル", "左官", "モルタル"] },
  { tradeId: "tr_11", tradeName: "電気設備工事", keywords: ["電気", "照明", "LED", "キュービクル", "分電盤", "配線", "弱電"] },
  { tradeId: "tr_12", tradeName: "給排水衛生設備工事", keywords: ["給排水", "衛生", "配管", "トイレ", "手洗", "グリストラップ"] },
  { tradeId: "tr_13", tradeName: "空調・換気設備工事", keywords: ["空調", "エアコン", "換気", "ダクト", "フード"] },
  { tradeId: "tr_14", tradeName: "外構・サイン工事", keywords: ["外構", "舗装", "アスファルト", "駐車場", "サイン", "看板"] },
];

export function analyzeQuoteText(
  rawText: string,
  projectType: string,
  unitPrices: UnitPriceRecord[]
) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedLines = lines
    .map((line, idx) => {
      const cols = line.includes("\t") ? line.split("\t") : line.split(/[,，]/);
      const itemName = (cols[0] ?? "").trim();
      if (!itemName || itemName.includes("項目") || itemName.includes("明細名称")) return null;

      const qty = Number((cols[1] ?? "1").replace(/[^\d.]/g, "")) || 1;
      const unit = (cols[2] ?? "式").trim() || "式";
      const unitPrice = Number((cols[3] ?? "0").replace(/[^\d.]/g, "")) || 0;
      const amount =
        cols[4] && cols[4].trim() !== ""
          ? Number(cols[4].replace(/[^\d.]/g, "")) || Math.round(qty * unitPrice)
          : Math.round(qty * unitPrice);

      // Classify trade
      const matchedTrade =
        TRADE_KEYWORDS.find((t) =>
          t.keywords.some((kw) => itemName.toLowerCase().includes(kw.toLowerCase()))
        ) ?? TRADE_KEYWORDS[7];

      // Compare against historical unit prices
      const refPrice = unitPrices.find(
        (u) =>
          u.trade_category_id === matchedTrade.tradeId &&
          (u.unit === unit || u.item_name.includes(itemName.slice(0, 3)))
      );

      let anomaly: "none" | "high" | "low" = "none";
      let diffPercent: number | null = null;
      if (refPrice && unitPrice > 0 && refPrice.unit_price > 0) {
        diffPercent = ((unitPrice - refPrice.unit_price) / refPrice.unit_price) * 100;
        if (diffPercent >= 20) anomaly = "high";
        else if (diffPercent <= -25) anomaly = "low";
      }

      return {
        id: `ql_${idx}`,
        item_name: itemName,
        trade_category_id: matchedTrade.tradeId,
        trade_name: matchedTrade.tradeName,
        quantity: qty,
        unit,
        unit_price: unitPrice,
        amount,
        ref_unit_price: refPrice?.unit_price ?? null,
        ref_item_name: refPrice?.item_name ?? null,
        diff_percent: diffPercent,
        anomaly,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // Detect missing trades vs construction type
  const requiredTrades =
    projectType === "店舗内装改修"
      ? ["tr_01", "tr_06", "tr_08", "tr_09", "tr_11", "tr_12"]
      : ["tr_01", "tr_03", "tr_04", "tr_05", "tr_08", "tr_11", "tr_12", "tr_14"];

  const presentIds = new Set(parsedLines.map((l) => l.trade_category_id));
  const missingTrades = requiredTrades
    .filter((tid) => !presentIds.has(tid))
    .map((tid) => {
      const m = TRADE_KEYWORDS.find((t) => t.tradeId === tid);
      return { trade_category_id: tid, trade_name: m?.tradeName ?? tid };
    });

  return {
    lines: parsedLines,
    total_amount: parsedLines.reduce((s, l) => s + l.amount, 0),
    anomaly_count: parsedLines.filter((l) => l.anomaly !== "none").length,
    missing_trades: missingTrades,
  };
}
