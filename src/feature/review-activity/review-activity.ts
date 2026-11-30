export type ActivityKind = "pr-select" | "pr-leave" | "right-tab" | "chat" | "scroll" | "focus" | "blur";

export type Activity = { at: string; kind: ActivityKind; detail?: string };

// 操作の間隔がこれ以内なら、その間も画面を見ていたとみなす
const MAX_GAP_MS = 5 * 60_000;
const SCROLL_INTERVAL_MS = 30_000;

// 推定値。実測はログ側にあり、ここでは「間隔が短い区間」を足すだけ
export function estimateReviewMs(log: Activity[]): number {
  let total = 0;
  for (let i = 1; i < log.length; i++) {
    const prev = log[i - 1];
    if (prev.kind === "blur" || prev.kind === "pr-leave") {
      continue;
    }
    const gap = Date.parse(log[i].at) - Date.parse(prev.at);
    if (gap > 0 && gap <= MAX_GAP_MS) {
      total += gap;
    }
  }
  return total;
}

// スクロールは連続して大量に起きるため、一定間隔で1件だけ残す
export function shouldRecordScroll(lastRecordedAt: number | null, now: number): boolean {
  return lastRecordedAt === null || now - lastRecordedAt >= SCROLL_INTERVAL_MS;
}

export function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}時間${m}分${s}秒`;
  }
  if (m > 0) {
    return `${m}分${s}秒`;
  }
  return `${s}秒`;
}

const TAB_NAMES: Record<string, string> = { diff: "Diff", chat: "Chat", insight: "Insight" };

const KIND_DESCRIPTIONS: Record<Exclude<ActivityKind, "right-tab">, string> = {
  "pr-select": "PRを開いた",
  "pr-leave": "PRから離れた",
  chat: "チャットで質問した",
  scroll: "スクロールした",
  focus: "ウィンドウに戻った",
  blur: "ウィンドウから離れた",
};

export function describeActivity(a: Activity): string {
  if (a.kind === "right-tab") {
    return `${TAB_NAMES[a.detail ?? ""] ?? a.detail ?? ""}タブをクリックした`;
  }
  return KIND_DESCRIPTIONS[a.kind] ?? a.kind;
}
