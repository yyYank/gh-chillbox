import { describe, expect, it } from "vitest";
import { docItemsByHunk, isDocPeekTarget } from "./diff-doc-peek";
import { parseDiff } from "./diff-parse";
import type { GoDocItem, GoPackage } from "../insights/godoc-preview/godoc-preview";

function item(
  name: string,
  file: string,
  startLine: number,
  endLine: number,
  change: GoDocItem["change"] = "modified",
) {
  return {
    kind: "func",
    name,
    decl: `func ${name}()`,
    docText: `${name} の説明。\n`,
    docHtml: "",
    file,
    startLine,
    endLine,
    change,
    changedParts: [],
  } satisfies GoDocItem;
}

function pkgs(items: GoDocItem[]): GoPackage[] {
  return [{ dir: "a", name: "a", docText: "", docHtml: "", change: "modified", items }];
}

// 10〜12 行目と 30〜31 行目の2つの hunk
const LINES = parseDiff(
  [
    "diff --git a/a/x.go b/a/x.go",
    "@@ -10,3 +10,3 @@",
    " l10",
    "-old",
    "+new",
    " l12",
    "@@ -30,2 +30,2 @@",
    " l30",
    " l31",
  ].join("\n"),
)[0].lines;

describe("docItemsByHunk", () => {
  it("hunk の行が宣言の範囲に入るとき、その宣言を hunk の行の位置に返す", () => {
    const result = docItemsByHunk("a/x.go", LINES, pkgs([item("A", "a/x.go", 8, 11)]));
    expect([...result.entries()].map(([idx, items]) => [idx, items.map((i) => i.name)])).toEqual([[0, ["A"]]]);
  });

  it("hunk が2つの宣言にまたがるとき、両方を行の順に返す", () => {
    const result = docItemsByHunk("a/x.go", LINES, pkgs([item("B", "a/x.go", 12, 20), item("A", "a/x.go", 1, 10)]));
    expect(result.get(0)?.map((i) => i.name)).toEqual(["A", "B"]);
  });

  it("範囲に入る宣言が無い hunk は、結果に含まれない", () => {
    const result = docItemsByHunk("a/x.go", LINES, pkgs([item("A", "a/x.go", 30, 40)]));
    expect([...result.keys()]).toEqual([5]);
  });

  it("別のファイルにある宣言は、行番号が重なっていても返らない", () => {
    const result = docItemsByHunk("a/x.go", LINES, pkgs([item("A", "a/y.go", 1, 100)]));
    expect(result.size).toBe(0);
  });

  it("removed の宣言と、ドキュメントの無い宣言は返らない", () => {
    const noDoc = { ...item("C", "a/x.go", 1, 100), docText: "" };
    const result = docItemsByHunk("a/x.go", LINES, pkgs([item("A", "a/x.go", 1, 100, "removed"), noDoc]));
    expect(result.size).toBe(0);
  });
});

describe("isDocPeekTarget", () => {
  it("godoc と同じく、_test.go を除く .go のファイルだけを対象にする", () => {
    expect(isDocPeekTarget("a/x.go")).toBe(true);
    expect(isDocPeekTarget("a/x_test.go")).toBe(false);
    expect(isDocPeekTarget("a/x.ts")).toBe(false);
    expect(isDocPeekTarget("vendor/a/x.go")).toBe(false);
    expect(isDocPeekTarget("a/testdata/x.go")).toBe(false);
  });
});
