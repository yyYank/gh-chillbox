import type { DiffLine } from "./diff-parse";

export type HunkHeader = {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  // `@@` の後ろにある文字列（git が付けた関数名など）。無ければ空文字
  section: string;
};

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/;

// hunk の行の文字列を分ける。形が合わなければ null
export function parseHunkHeader(content: string): HunkHeader | null {
  const m = content.match(HUNK_HEADER);
  if (!m) {
    return null;
  }
  return {
    oldStart: Number(m[1]),
    oldCount: m[2] === undefined ? 1 : Number(m[2]),
    newStart: Number(m[3]),
    newCount: m[4] === undefined ? 1 : Number(m[4]),
    section: m[5],
  };
}

// ファイルの行の並びから、各 hunk の行が何番目かを求める（行の位置 → 番号と総数）
export function hunkPositions(lines: DiffLine[]): Map<number, { index: number; total: number }> {
  const hunkIdxs = lines.flatMap((l, i) => (l.type === "hunk" ? [i] : []));
  return new Map(hunkIdxs.map((idx, n) => [idx, { index: n + 1, total: hunkIdxs.length }]));
}
