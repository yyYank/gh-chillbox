import { describe, expect, it } from "vitest";
import { foldRegions, indentWidth, visibleRows } from "./diff-indent-fold";
import type { DiffLine } from "./diff-parse";

function ctx(content: string): DiffLine {
  return { type: "context", content, oldLine: 1, newLine: 1 };
}

const FUNC: DiffLine[] = [
  ctx("func Create(ctx context.Context) error {"),
  ctx("    if err := validate(ctx); err != nil {"),
  ctx("        return err"),
  ctx("    }"),
  ctx("    return save(ctx)"),
  ctx("}"),
];

describe("indentWidth", () => {
  it("行頭の空白の数を字下げの幅として返す", () => {
    expect(indentWidth("    a", 4)).toBe(4);
    expect(indentWidth("a", 4)).toBe(0);
  });

  it("タブは決まった幅の空白として数える", () => {
    expect(indentWidth("\t\ta", 4)).toBe(8);
    expect(indentWidth("\t a", 2)).toBe(3);
  });

  it("空行と空白だけの行は null を返す", () => {
    expect(indentWidth("", 4)).toBeNull();
    expect(indentWidth("   ", 4)).toBeNull();
  });
});

describe("foldRegions", () => {
  it("字下げが深い行が続く範囲が1つのブロックになり、閉じ括弧の行は含まれない", () => {
    const regions = foldRegions(FUNC, 3, 4);
    expect(regions[0]).toEqual({ headIdx: 0, startIdx: 1, endIdx: 4, additions: 0, deletions: 0 });
  });

  it("入れ子のブロックが、外側と内側の両方で求まる", () => {
    const regions = foldRegions(FUNC, 1, 4);
    expect(regions.map((r) => [r.headIdx, r.startIdx, r.endIdx])).toEqual([
      [0, 1, 4],
      [1, 2, 2],
    ]);
  });

  it("minLines に満たないブロックは求まらない", () => {
    const regions = foldRegions(FUNC, 3, 4);
    expect(regions.map((r) => r.headIdx)).toEqual([0]);
  });

  it("ブロックの途中の空行は含まれ、末尾の空行は含まれない", () => {
    const lines = [ctx("a {"), ctx("  b"), ctx(""), ctx("  c"), ctx(""), ctx("d")];
    expect(foldRegions(lines, 1, 4)).toEqual([{ headIdx: 0, startIdx: 1, endIdx: 3, additions: 0, deletions: 0 }]);
  });

  it("ブロックが hunk の行をまたがない", () => {
    const lines: DiffLine[] = [
      ctx("a {"),
      ctx("  b"),
      { type: "hunk", content: "@@ -10,2 +10,2 @@", oldLine: null, newLine: null },
      ctx("  c"),
      ctx("  d"),
    ];
    expect(foldRegions(lines, 1, 4)).toEqual([{ headIdx: 0, startIdx: 1, endIdx: 1, additions: 0, deletions: 0 }]);
  });

  it("ブロックの中の追加行数と削除行数を数える", () => {
    const lines: DiffLine[] = [
      ctx("a {"),
      { type: "del", content: "  old1", oldLine: 2, newLine: null },
      { type: "del", content: "  old2", oldLine: 3, newLine: null },
      { type: "add", content: "  new", oldLine: null, newLine: 2 },
      ctx("}"),
    ];
    expect(foldRegions(lines, 1, 4)[0]).toMatchObject({ additions: 1, deletions: 2 });
  });
});

describe("visibleRows", () => {
  it("何も畳んでいないときは、すべての行を出す", () => {
    const regions = foldRegions(FUNC, 1, 4);
    expect(visibleRows(6, regions, new Set()).map((r) => (r.kind === "line" ? r.idx : "folded"))).toEqual([
      0, 1, 2, 3, 4, 5,
    ]);
  });

  it("畳んだブロックは、畳んだ行1つに置き換わる", () => {
    const regions = foldRegions(FUNC, 1, 4);
    const rows = visibleRows(6, regions, new Set([1]));
    expect(rows.map((r) => (r.kind === "line" ? r.idx : `folded:${r.region.headIdx}`))).toEqual([
      0,
      1,
      "folded:1",
      3,
      4,
      5,
    ]);
  });

  it("外側を畳むと、内側の行も表示されない", () => {
    const regions = foldRegions(FUNC, 1, 4);
    const rows = visibleRows(6, regions, new Set([0, 1]));
    expect(rows.map((r) => (r.kind === "line" ? r.idx : `folded:${r.region.headIdx}`))).toEqual([0, "folded:0", 5]);
  });
});
