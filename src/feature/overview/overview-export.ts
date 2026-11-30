import { formatDuration } from "../review-activity/review-activity";
import type { OverviewRow } from "./overview";

type Titles = Record<string, string | null>;
type FormatDate = (iso: string) => string;

const defaultFormatDate: FormatDate = (iso) => new Date(iso).toLocaleString("ja-JP");

const titleOf = (titles: Titles, r: OverviewRow) => titles[`${r.repo}:${r.number}`] ?? "";

// 表のセル区切りと改行で行が崩れないようにする
const mdCell = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const tsvCell = (s: string) => s.replace(/[\t\r\n]+/g, " ");

export function toMarkdown(rows: OverviewRow[], titles: Titles, formatDate: FormatDate = defaultFormatDate): string {
  const lines = [
    "| リポジトリ | PR | タイトル | 推定時間 | 操作数 | 最後の操作 |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows.map((r) =>
      [
        "",
        mdCell(r.repo),
        `[#${r.number}](https://github.com/${r.repo}/pull/${r.number})`,
        mdCell(titleOf(titles, r)),
        formatDuration(r.estimateMs),
        String(r.count),
        formatDate(r.lastAt),
        "",
      ]
        .join(" | ")
        .trim(),
    ),
  ];
  return lines.join("\n");
}

// 表計算で集計しやすいよう、推定時間は秒の数値で出す
export function toTsv(rows: OverviewRow[], titles: Titles, formatDate: FormatDate = defaultFormatDate): string {
  const lines = [
    ["リポジトリ", "PR", "タイトル", "推定時間(秒)", "操作数", "最後の操作"].join("\t"),
    ...rows.map((r) =>
      [
        tsvCell(r.repo),
        String(r.number),
        tsvCell(titleOf(titles, r)),
        String(Math.floor(r.estimateMs / 1000)),
        String(r.count),
        tsvCell(formatDate(r.lastAt)),
      ].join("\t"),
    ),
  ];
  return lines.join("\n");
}

export function copyText(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}

export function downloadText(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
