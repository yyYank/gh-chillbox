import { describe, it, expect } from "vitest";
import type { ApiEndpoint } from "../api-preview/api-preview";
import type { TestCaseItem, TestFileItem } from "../tests-preview/tests-preview";
import { MAX_LISTED_ITEMS, endpointGroupTarget, endpointTarget, testGroupTarget, testTargets } from "./insight-target";

function tc(names: string[], over: Partial<TestCaseItem> = {}): TestCaseItem {
  return { kind: "test", names, line: 1, dynamic: false, modifiers: [], change: "unchanged", ...over };
}

function file(cases: TestCaseItem[]): TestFileItem {
  return { path: "a.test.ts", framework: "jest", category: "unit", changed: true, cases };
}

describe("testTargets", () => {
  it("同じ名前のテストが複数あっても別のキーになる", () => {
    const cases = [tc(["x"]), tc(["x"]), tc(["y"])];
    const targets = testTargets([file(cases)]);
    expect(new Set(cases.map((c) => targets.get(c)?.key)).size).toBe(3);
  });

  it("行番号や変化の種類が変わっても同じキーになる", () => {
    const before = tc(["x"], { line: 1 });
    const after = tc(["x"], { line: 9, change: "modified" });
    expect(testTargets([file([before])]).get(before)?.key).toBe(testTargets([file([after])]).get(after)?.key);
  });

  it("名前のパスと行番号を渡し、削除されたテストには印を付ける", () => {
    const c = tc(["A", "x"], { line: 7, change: "removed" });
    expect(testTargets([file([c])]).get(c)).toMatchObject({
      kind: "test",
      path: "a.test.ts",
      title: "A > x",
      detail: "種類: test\n変化: removed\n変更前の行番号: 7",
      removed: true,
    });
  });
});

const endpoint: ApiEndpoint = {
  method: "GET",
  path: "/users",
  operationId: "listUsers",
  tags: [],
  deprecated: false,
  parameters: [],
  responses: [],
  change: "modified",
  changedParts: ["parameters", "responses"],
};

describe("endpointTarget", () => {
  it("メソッドとパスで特定し、変更箇所も渡す", () => {
    expect(endpointTarget("api.yaml", endpoint)).toMatchObject({
      kind: "endpoint",
      path: "api.yaml",
      title: "GET /users",
      detail: "変化: modified\noperationId: listUsers\n変更箇所: parameters, responses",
      removed: false,
    });
  });

  it("ファイルかメソッドが違えば別のキーになる", () => {
    const keys = [
      endpointTarget("a.yaml", endpoint).key,
      endpointTarget("b.yaml", endpoint).key,
      endpointTarget("a.yaml", { ...endpoint, method: "POST" }).key,
    ];
    expect(new Set(keys).size).toBe(3);
  });
});

describe("testGroupTarget", () => {
  const a = file([tc(["A", "x"], { line: 3, change: "added" })]);
  const b = { ...file([tc(["y"], { line: 5, change: "removed" })]), path: "b.test.ts" };

  it("全ファイルのテスト名を、ファイルのパスごとに並べる", () => {
    expect(testGroupTarget([a, b], "changed")).toMatchObject({
      kind: "tests",
      path: undefined,
      title: "全テスト（差分）",
      detail: "a.test.ts\n- [test] A > x（L3、added）\nb.test.ts\n- [test] y（変更前の L5、removed）",
      removed: false,
    });
  });

  it("1ファイルのときはそのパスを持ち、全体とも差分/全部とも別のキーになる", () => {
    const one = testGroupTarget([a], "changed", a.path);
    expect(one).toMatchObject({ path: "a.test.ts", title: "a.test.ts の全テスト（差分）" });
    const keys = [
      one,
      testGroupTarget([a], "all", a.path),
      testGroupTarget([a], "changed"),
      testGroupTarget([a], "all"),
    ];
    expect(new Set(keys.map((t) => t.key)).size).toBe(4);
  });

  it("件数が多すぎるときは、入りきらないファイルをパスと件数だけにする", () => {
    const big = file(Array.from({ length: MAX_LISTED_ITEMS + 1 }, (_, i) => tc([`t${i}`])));
    const { detail } = testGroupTarget([big, b], "all");
    expect(detail).toContain(`a.test.ts（${MAX_LISTED_ITEMS + 1}件。名前は省略）\nb.test.ts\n- [test] y`);
    expect(detail).not.toContain("t0");
  });
});

describe("endpointGroupTarget", () => {
  it("endpoint をファイルごとに並べ、変化と変更箇所をつける", () => {
    const target = endpointGroupTarget([{ path: "api.yaml", endpoints: [endpoint] }], "all");
    expect(target).toMatchObject({
      kind: "endpoints",
      title: "全 endpoint（全部）",
      detail: "api.yaml\n- GET /users（modified: parameters, responses）",
    });
  });
});
