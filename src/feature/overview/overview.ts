import { type Activity, estimateReviewMs } from "../review-activity/review-activity";

export type OverviewRow = { repo: string; number: number; estimateMs: number; count: number; lastAt: string };

// 保存キーは `${repo}:${number}`。repo に ":" は含まれないため最後の ":" で分ける
function parseKey(key: string): { repo: string; number: number } | null {
  const i = key.lastIndexOf(":");
  if (i <= 0) {
    return null;
  }
  const number = Number(key.slice(i + 1));
  return Number.isInteger(number) && number > 0 ? { repo: key.slice(0, i), number } : null;
}

export function summarizeOverview(all: Record<string, Activity[]>): OverviewRow[] {
  const rows: OverviewRow[] = [];
  for (const [key, log] of Object.entries(all)) {
    const parsed = parseKey(key);
    if (!parsed || log.length === 0) {
      continue;
    }
    rows.push({ ...parsed, estimateMs: estimateReviewMs(log), count: log.length, lastAt: log[log.length - 1].at });
  }
  return rows.sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt));
}
