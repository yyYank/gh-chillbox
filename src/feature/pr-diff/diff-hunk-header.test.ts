import { describe, expect, it } from "vitest";
import { hunkPositions, parseHunkHeader } from "./diff-hunk-header";
import { parseDiff } from "./diff-parse";

describe("parseHunkHeader", () => {
  it("行番号の範囲と、@@ の後ろの文字列が分かれる", () => {
    expect(parseHunkHeader("@@ -42,7 +42,9 @@ func (s *OrderService) Create(ctx context.Context) error {")).toEqual({
      oldStart: 42,
      oldCount: 7,
      newStart: 42,
      newCount: 9,
      section: "func (s *OrderService) Create(ctx context.Context) error {",
    });
  });

  it("@@ の後ろに文字列が無いとき、section が空文字になる", () => {
    expect(parseHunkHeader("@@ -1,3 +1,4 @@")?.section).toBe("");
  });

  it("行数を省いた形を、行数1として読める", () => {
    expect(parseHunkHeader("@@ -1 +1 @@")).toEqual({ oldStart: 1, oldCount: 1, newStart: 1, newCount: 1, section: "" });
  });

  it("文字列の中に @@ が含まれていても、正しく分かれる", () => {
    expect(parseHunkHeader("@@ -5,2 +5,2 @@ const a = '@@ x @@';")?.section).toBe("const a = '@@ x @@';");
  });

  it("hunk の行でない文字列には null を返す", () => {
    expect(parseHunkHeader("const a = 1;")).toBeNull();
    expect(parseHunkHeader("@@ broken @@")).toBeNull();
  });
});

describe("hunkPositions", () => {
  it("hunk の行ごとに、1 から始まる番号と総数を返す", () => {
    const raw = ["diff --git a/a.ts b/a.ts", "@@ -1,1 +1,1 @@", "-a", "+A", "@@ -10,1 +10,1 @@ fn", "-b", "+B"].join(
      "\n",
    );
    const positions = hunkPositions(parseDiff(raw)[0].lines);
    expect([...positions]).toEqual([
      [0, { index: 1, total: 2 }],
      [3, { index: 2, total: 2 }],
    ]);
  });

  it("hunk が1つのファイルでは、総数が 1 になる", () => {
    const raw = ["diff --git a/a.ts b/a.ts", "@@ -1,1 +1,1 @@", "-a", "+A"].join("\n");
    expect([...hunkPositions(parseDiff(raw)[0].lines)]).toEqual([[0, { index: 1, total: 1 }]]);
  });
});
