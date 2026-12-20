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
    expect(treeContextRows(paths, "internal/usecase/order/create.go", 5, {})).toEqual([
      { kind: "ancestor", depth: 0, name: "internal", viewed: 0, total: 4 },
      { kind: "ancestor", depth: 1, name: "usecase", viewed: 0, total: 3 },
      { kind: "ancestor", depth: 2, name: "order", viewed: 0, total: 2 },
      { kind: "current", depth: 3, name: "create.go", viewed: false },
      { kind: "sibling-file", depth: 3, name: "cancel.go", viewed: false },
      { kind: "sibling-dir", depth: 2, name: "user", viewed: 0, total: 1 },
      { kind: "sibling-dir", depth: 1, name: "gateway", viewed: 0, total: 1 },
      { kind: "sibling-file", depth: 0, name: "README.md", viewed: false },
    ]);
  });

  it("ancestor と sibling-dir に、配下の viewed の数と総数を持たせる", () => {
    const states = {
      "internal/usecase/order/cancel.go": "VIEWED",
      "internal/usecase/user/find.go": "VIEWED",
      "internal/gateway/payment/client.go": "DISMISSED",
    } as const;
    const rows = treeContextRows(paths, "internal/usecase/order/create.go", 5, states);
    expect(rows).toContainEqual({ kind: "ancestor", depth: 0, name: "internal", viewed: 2, total: 4 });
    expect(rows).toContainEqual({ kind: "ancestor", depth: 2, name: "order", viewed: 1, total: 2 });
    expect(rows).toContainEqual({ kind: "sibling-dir", depth: 2, name: "user", viewed: 1, total: 1 });
    expect(rows).toContainEqual({ kind: "sibling-dir", depth: 1, name: "gateway", viewed: 0, total: 1 });
  });

  it("current と sibling-file の viewed が、状態と合う", () => {
    const states = { "internal/usecase/order/create.go": "VIEWED", "README.md": "UNVIEWED" } as const;
    const rows = treeContextRows(paths, "internal/usecase/order/create.go", 5, states);
    expect(rows).toContainEqual({ kind: "current", depth: 3, name: "create.go", viewed: true });
    expect(rows).toContainEqual({ kind: "sibling-file", depth: 0, name: "README.md", viewed: false });
  });

  it("隣のディレクトリの中身は行として出さず、配下の差分ファイル数だけを持つ", () => {
    const rows = treeContextRows([...paths, "internal/gateway/db/conn.go"], "internal/usecase/order/create.go", 5, {});
    expect(rows).toContainEqual({ kind: "sibling-dir", depth: 1, name: "gateway", viewed: 0, total: 2 });
    expect(rows.some((r) => "name" in r && (r.name === "payment" || r.name === "client.go"))).toBe(false);
  });

  it("リポジトリ直下のファイルを見ているときは、階層の行が無い", () => {
    const rows = treeContextRows(paths, "README.md", 5, {});
    expect(rows.some((r) => r.kind === "ancestor")).toBe(false);
    expect(rows).toEqual([
      { kind: "sibling-dir", depth: 0, name: "internal", viewed: 0, total: 4 },
      { kind: "current", depth: 0, name: "README.md", viewed: false },
    ]);
  });

  it("同じ階層の隣が上限を超えたときは、残りを more にまとめ、件数だけを持つ", () => {
    const many = ["d/a.go", "d/b.go", "d/c.go", "d/e.go", "d/f.go"];
    expect(treeContextRows(many, "d/c.go", 2, {})).toEqual([
      { kind: "ancestor", depth: 0, name: "d", viewed: 0, total: 5 },
      { kind: "sibling-file", depth: 1, name: "a.go", viewed: false },
      { kind: "sibling-file", depth: 1, name: "b.go", viewed: false },
      { kind: "current", depth: 1, name: "c.go", viewed: false },
      { kind: "more", depth: 1, count: 2 },
    ]);
  });
});
