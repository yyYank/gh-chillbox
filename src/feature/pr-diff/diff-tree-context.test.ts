import { describe, it, expect } from "vitest";
import { treeContextRows } from "./diff-tree-context";

const paths = [
  "internal/usecase/order/create.go",
  "internal/usecase/order/cancel.go",
  "internal/usecase/user/find.go",
  "internal/gateway/payment/client.go",
  "README.md",
];

describe("treeContextRows", () => {
  it("今のファイルまでの階層と、各階層の隣にある差分を diff の表示順で並べる", () => {
    expect(treeContextRows(paths, "internal/usecase/order/create.go", 5)).toEqual([
      { kind: "ancestor", depth: 0, name: "internal" },
      { kind: "ancestor", depth: 1, name: "usecase" },
      { kind: "ancestor", depth: 2, name: "order" },
      { kind: "current", depth: 3, name: "create.go" },
      { kind: "sibling-file", depth: 3, name: "cancel.go" },
      { kind: "sibling-dir", depth: 2, name: "user", fileCount: 1 },
      { kind: "sibling-dir", depth: 1, name: "gateway", fileCount: 1 },
      { kind: "sibling-file", depth: 0, name: "README.md" },
    ]);
  });

  it("隣のディレクトリの中身は行として出さず、配下の差分ファイル数だけを持つ", () => {
    const rows = treeContextRows([...paths, "internal/gateway/db/conn.go"], "internal/usecase/order/create.go", 5);
    expect(rows).toContainEqual({ kind: "sibling-dir", depth: 1, name: "gateway", fileCount: 2 });
    expect(rows.some((r) => "name" in r && (r.name === "payment" || r.name === "client.go"))).toBe(false);
  });

  it("リポジトリ直下のファイルを見ているときは、階層の行が無い", () => {
    const rows = treeContextRows(paths, "README.md", 5);
    expect(rows.some((r) => r.kind === "ancestor")).toBe(false);
    expect(rows).toEqual([
      { kind: "sibling-dir", depth: 0, name: "internal", fileCount: 4 },
      { kind: "current", depth: 0, name: "README.md" },
    ]);
  });

  it("同じ階層の隣が上限を超えたときは、残りを more にまとめる", () => {
    const many = ["d/a.go", "d/b.go", "d/c.go", "d/e.go", "d/f.go"];
    expect(treeContextRows(many, "d/c.go", 2)).toEqual([
      { kind: "ancestor", depth: 0, name: "d" },
      { kind: "sibling-file", depth: 1, name: "a.go" },
      { kind: "sibling-file", depth: 1, name: "b.go" },
      { kind: "current", depth: 1, name: "c.go" },
      { kind: "more", depth: 1, count: 2 },
    ]);
  });
});
