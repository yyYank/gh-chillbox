import type { GoDocItem, GoPackage } from "../insights/godoc-preview/godoc-preview";
import type { DiffLine } from "./diff-parse";

// server/godoc/godoc-collect.ts と同じく、vendor と testdata の配下は対象にしない
const EXCLUDED_DIR = /(^|\/)(vendor|testdata)(\/|$)/;

// godoc の対象と同じく、_test.go を除く .go のファイルだけを対象にする
export function isDocPeekTarget(path: string): boolean {
  return path.endsWith(".go") && !path.endsWith("_test.go") && !EXCLUDED_DIR.test(path);
}

// hunk の行の位置ごとに、その hunk に含まれる行（変更後の行番号）が範囲に入る宣言を返す。
// PR ブランチの先頭に無い removed の宣言と、ドキュメントの無い宣言は返さない
export function docItemsByHunk(path: string, lines: DiffLine[], packages: GoPackage[]): Map<number, GoDocItem[]> {
  const candidates = packages
    .flatMap((p) => p.items)
    .filter((i) => i.file === path && i.change !== "removed" && i.docText.trim() !== "")
    .sort((a, b) => a.startLine - b.startLine);
  const result = new Map<number, GoDocItem[]>();
  if (candidates.length === 0) {
    return result;
  }
  for (let h = 0; h < lines.length; h++) {
    if (lines[h].type !== "hunk") {
      continue;
    }
    const newLines: number[] = [];
    for (let i = h + 1; i < lines.length && lines[i].type !== "hunk"; i++) {
      const n = lines[i].newLine;
      if (n !== null) {
        newLines.push(n);
      }
    }
    const items = candidates.filter((c) => newLines.some((n) => n >= c.startLine && n <= c.endLine));
    if (items.length > 0) {
      result.set(h, items);
    }
  }
  return result;
}
