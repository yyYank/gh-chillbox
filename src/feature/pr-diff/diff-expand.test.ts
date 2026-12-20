import { describe, expect, it } from "vitest";
import { contextLines, expandGap, gapsOf, lineCount } from "./diff-expand";
import { parseDiff, type DiffLine } from "./diff-parse";

function linesOf(raw: string): DiffLine[] {
  return parseDiff(raw)[0].lines;
}

// 1〜30 行目のうち、10 行目を変え、20 行目の後に1行足した差分
const RAW = [
  "diff --git a/a.ts b/a.ts",
  "--- a/a.ts",
  "+++ b/a.ts",
  "@@ -9,3 +9,3 @@",
  " l9",
  "-l10",
  "+L10",
  " l11",
  "@@ -19,3 +19,4 @@",
  " l19",
  " l20",
  "+new",
  " l21",
].join("\n");

// 変更後のファイル全文（31 行）
const CONTENT = `${[
  ...Array.from({ length: 9 }, (_, i) => `l${i + 1}`),
  "L10",
  ...Array.from({ length: 10 }, (_, i) => `l${i + 11}`),
  "new",
  ...Array.from({ length: 10 }, (_, i) => `l${i + 21}`),
].join("\n")}\n`;

describe("gapsOf", () => {
  it("最初の hunk が1行目から始まらないとき、先頭の間ができる", () => {
    const gaps = gapsOf(linesOf(RAW), null);
    expect(gaps[0]).toEqual({ hunkIdx: 0, newStart: 1, newEnd: 8, oldOffset: 0 });
  });

  it("hunk と hunk の間の範囲を求める", () => {
    const gaps = gapsOf(linesOf(RAW), null);
    expect(gaps[1]).toEqual({ hunkIdx: 5, newStart: 12, newEnd: 18, oldOffset: 0 });
  });

  it("hunk が隣り合って間に行が無いとき、間ができない", () => {
    const raw = ["diff --git a/a.ts b/a.ts", "@@ -1,2 +1,2 @@", " a", "-b", "+B", "@@ -3,1 +3,1 @@", "-c", "+C"].join(
      "\n",
    );
    const gaps = gapsOf(linesOf(raw), 3);
    expect(gaps).toEqual([]);
  });

  it("追加行と削除行の数が違う hunk のあとで、変更前の行番号を求める差が正しい", () => {
    const gaps = gapsOf(linesOf(RAW), 31);
    // 20 行目の後に1行足したので、末尾の間では変更後が変更前より1つ大きい
    expect(gaps[2]).toEqual({ hunkIdx: null, newStart: 23, newEnd: 31, oldOffset: 1 });
  });

  it("全文の行数が分からないとき、末尾の間の newEnd は null になる", () => {
    const gaps = gapsOf(linesOf(RAW), null);
    expect(gaps[2]).toEqual({ hunkIdx: null, newStart: 23, newEnd: null, oldOffset: 1 });
  });

  it("最後の hunk がファイルの最終行で終わるとき、末尾の間ができない", () => {
    const gaps = gapsOf(linesOf(RAW), 22);
    expect(gaps.map((g) => g.hunkIdx)).toEqual([0, 5]);
  });

  it("削除されたファイルには間が無い", () => {
    const raw = ["diff --git a/a.ts b/a.ts", "deleted file mode 100644", "@@ -1,2 +0,0 @@", "-a", "-b"].join("\n");
    expect(gapsOf(linesOf(raw), null)).toEqual([]);
  });

  it("hunk が無いファイルには間が無い", () => {
    const raw = ["diff --git a/a.png b/a.png", "Binary files a/a.png and b/a.png differ"].join("\n");
    expect(gapsOf(linesOf(raw), null)).toEqual([]);
  });
});

describe("contextLines", () => {
  it("指定した範囲の行を、変更前と変更後の行番号を持つ context として作る", () => {
    expect(contextLines("a\nb\nc\nd\n", 2, 3, 1)).toEqual([
      { type: "context", content: "b", oldLine: 1, newLine: 2 },
      { type: "context", content: "c", oldLine: 2, newLine: 3 },
    ]);
  });
});

describe("lineCount", () => {
  it("最終行に改行が無いファイルでも、行数がずれない", () => {
    expect(lineCount("a\nb\nc\n")).toBe(3);
    expect(lineCount("a\nb\nc")).toBe(3);
  });
});

describe("expandGap", () => {
  it("「上へ広げる」は hunk に近い側から足し、hunk の行の直後に並べる", () => {
    const lines = linesOf(RAW);
    const gap = gapsOf(lines, null)[1];
    const next = expandGap(lines, gap, CONTENT, "up", 3);
    expect(next[5].type).toBe("hunk");
    expect(next.slice(6, 9).map((l) => l.newLine)).toEqual([16, 17, 18]);
    expect(next[9].content).toBe("l19");
  });

  it("「下へ広げる」は前の hunk に近い側から足し、hunk の行の直前に並べる", () => {
    const lines = linesOf(RAW);
    const gap = gapsOf(lines, null)[1];
    const next = expandGap(lines, gap, CONTENT, "down", 3);
    expect(next.slice(5, 8).map((l) => [l.newLine, l.oldLine, l.content])).toEqual([
      [12, 12, "l12"],
      [13, 13, "l13"],
      [14, 14, "l14"],
    ]);
    expect(next[8].type).toBe("hunk");
  });

  it("広げたあとも、残りの間を正しく求められる", () => {
    const lines = linesOf(RAW);
    const once = expandGap(lines, gapsOf(lines, null)[1], CONTENT, "down", 3);
    const twice = expandGap(once, gapsOf(once, null)[1], CONTENT, "up", 3);
    expect(gapsOf(twice, null)[1]).toMatchObject({ newStart: 15, newEnd: 15 });
  });

  it("間の残りが step より少ないとき、残りをすべて足し、その間の hunk の行が消える", () => {
    const lines = linesOf(RAW);
    const next = expandGap(lines, gapsOf(lines, null)[1], CONTENT, "up", 20);
    expect(next.filter((l) => l.type === "hunk")).toHaveLength(1);
    expect(next.slice(5, 12).map((l) => l.newLine)).toEqual([12, 13, 14, 15, 16, 17, 18]);
    expect(gapsOf(next, null).map((g) => g.hunkIdx)).toEqual([0, null]);
  });

  it("「すべて広げる」は先頭の間をすべて足し、先頭の hunk の行が消える", () => {
    const lines = linesOf(RAW);
    const next = expandGap(lines, gapsOf(lines, null)[0], CONTENT, "all", 20);
    expect(next[0]).toEqual({ type: "context", content: "l1", oldLine: 1, newLine: 1 });
    expect(next[8].content).toBe("l9");
  });

  it("末尾の間を広げると、最後の hunk の下に変更前の行番号付きで足す", () => {
    const lines = linesOf(RAW);
    const next = expandGap(lines, gapsOf(lines, null)[2], CONTENT, "down", 2);
    expect(next.slice(-2)).toEqual([
      { type: "context", content: "l22", oldLine: 22, newLine: 23 },
      { type: "context", content: "l23", oldLine: 23, newLine: 24 },
    ]);
    expect(gapsOf(next, lineCount(CONTENT))[2]).toMatchObject({ newStart: 25, newEnd: 31 });
  });
});
