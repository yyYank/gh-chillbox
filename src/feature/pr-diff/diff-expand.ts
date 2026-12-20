import type { DiffLine } from "./diff-parse";

export type Gap = {
  // 間の直後にある hunk の行の位置。末尾の間は null
  hunkIdx: number | null;
  // 変更後の行番号での範囲（両端を含む）。末尾の間は、全文を取得するまで end が null
  newStart: number;
  newEnd: number | null;
  // 変更後の行番号から変更前の行番号を求めるための差（変更前 = 変更後 - oldOffset）
  oldOffset: number;
};

export type ExpandDirection = "up" | "down" | "all";

function splitContent(content: string): string[] {
  const rows = content.split("\n");
  // 最終行の改行のあとの空文字は行に数えない
  if (rows.length > 0 && rows[rows.length - 1] === "") {
    rows.pop();
  }
  return rows;
}

export function lineCount(content: string): number {
  return splitContent(content).length;
}

// 表示中の行から、間を求める
export function gapsOf(lines: DiffLine[], totalLines: number | null): Gap[] {
  // hunk が無いファイル（バイナリ・名前の変更だけ）と、
  // 変更後の行が1行も無いファイル（削除されたファイル）は広げない
  if (!lines.some((l) => l.type === "hunk") || !lines.some((l) => l.newLine !== null)) {
    return [];
  }
  const gaps: Gap[] = [];
  let newNext = 1;
  let oldNext = 1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.type === "hunk") {
      const first = lines.slice(i + 1).find((l) => l.type !== "hunk");
      if (!first) {
        continue;
      }
      const oldOffset = newNext - oldNext;
      const newEnd = first.newLine !== null ? first.newLine - 1 : (first.oldLine ?? oldNext) - 1 + oldOffset;
      if (newEnd >= newNext) {
        gaps.push({ hunkIdx: i, newStart: newNext, newEnd, oldOffset });
      }
      continue;
    }
    if (line.newLine !== null) {
      newNext = line.newLine + 1;
    }
    if (line.oldLine !== null) {
      oldNext = line.oldLine + 1;
    }
  }
  if (totalLines === null || totalLines >= newNext) {
    gaps.push({ hunkIdx: null, newStart: newNext, newEnd: totalLines, oldOffset: newNext - oldNext });
  }
  return gaps;
}

// 全文から、指定した範囲の行を context として作る
export function contextLines(content: string, newStart: number, newEnd: number, oldOffset: number): DiffLine[] {
  const rows = splitContent(content);
  const result: DiffLine[] = [];
  for (let n = newStart; n <= Math.min(newEnd, rows.length); n++) {
    result.push({ type: "context", content: rows[n - 1], oldLine: n - oldOffset, newLine: n });
  }
  return result;
}

// 間の一部またはすべてを足した、新しい行の並びを返す
export function expandGap(
  lines: DiffLine[],
  gap: Gap,
  content: string,
  direction: ExpandDirection,
  step: number,
): DiffLine[] {
  const end = gap.hunkIdx === null ? lineCount(content) : (gap.newEnd ?? lineCount(content));
  const size = end - gap.newStart + 1;
  if (size <= 0) {
    return lines;
  }
  const at = gap.hunkIdx ?? lines.length;
  if (direction === "all" || size <= step) {
    const added = contextLines(content, gap.newStart, end, gap.oldOffset);
    // 間をすべて足したら、前後の hunk がつながるので hunk の行を消す
    const removeCount = gap.hunkIdx === null ? 0 : 1;
    return [...lines.slice(0, at), ...added, ...lines.slice(at + removeCount)];
  }
  // 末尾の間は下に hunk が無いので、上側から足す
  if (direction === "down" || gap.hunkIdx === null) {
    const added = contextLines(content, gap.newStart, gap.newStart + step - 1, gap.oldOffset);
    return [...lines.slice(0, at), ...added, ...lines.slice(at)];
  }
  const added = contextLines(content, end - step + 1, end, gap.oldOffset);
  return [...lines.slice(0, at + 1), ...added, ...lines.slice(at + 1)];
}
