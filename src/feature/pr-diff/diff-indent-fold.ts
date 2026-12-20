import type { DiffLine } from "./diff-parse";

// ファイル単位の開け閉め（diff-fold / FoldRecords）と取り違えないよう indent-fold と呼ぶ
export type FoldRegion = {
  // 始まりの行の位置（畳んでも残る）
  headIdx: number;
  // 隠す範囲（両端を含む）
  startIdx: number;
  endIdx: number;
  additions: number;
  deletions: number;
};

export type VisibleRow = { kind: "line"; idx: number } | { kind: "folded"; region: FoldRegion };

// 行の字下げの幅を返す。空行は null
export function indentWidth(content: string, tabWidth: number): number | null {
  let width = 0;
  for (const ch of content) {
    if (ch === " ") {
      width += 1;
    } else if (ch === "\t") {
      width += tabWidth;
    } else {
      return width;
    }
  }
  return null;
}

// 表示中の行から、畳めるブロックを求める。ブロックは hunk の行をまたがない
export function foldRegions(lines: DiffLine[], minLines: number, tabWidth: number): FoldRegion[] {
  const widths = lines.map((l) => (l.type === "hunk" ? null : indentWidth(l.content, tabWidth)));
  const regions: FoldRegion[] = [];
  for (let head = 0; head < lines.length; head++) {
    const headWidth = widths[head];
    if (lines[head].type === "hunk" || headWidth === null) {
      continue;
    }
    // 空行は字下げの比較に使わない。最後の深い行までをブロックとする
    let endIdx = -1;
    for (let i = head + 1; i < lines.length && lines[i].type !== "hunk"; i++) {
      const w = widths[i];
      if (w === null) {
        continue;
      }
      if (w <= headWidth) {
        break;
      }
      endIdx = i;
    }
    if (endIdx === -1 || endIdx - head < minLines) {
      continue;
    }
    const inner = lines.slice(head + 1, endIdx + 1);
    regions.push({
      headIdx: head,
      startIdx: head + 1,
      endIdx,
      additions: inner.filter((l) => l.type === "add").length,
      deletions: inner.filter((l) => l.type === "del").length,
    });
  }
  return regions;
}

// 畳んでいるブロックを除いた、表示する行の位置を返す
export function visibleRows(lineCount: number, regions: FoldRegion[], folded: ReadonlySet<number>): VisibleRow[] {
  const byStart = new Map(regions.filter((r) => folded.has(r.headIdx)).map((r) => [r.startIdx, r]));
  const rows: VisibleRow[] = [];
  for (let i = 0; i < lineCount; i++) {
    const region = byStart.get(i);
    if (region) {
      rows.push({ kind: "folded", region });
      i = region.endIdx;
      continue;
    }
    rows.push({ kind: "line", idx: i });
  }
  return rows;
}
