import { describe, it, expect } from "vitest";
import type { ApiEndpoint } from "../api-preview/api-preview";
import type { TestCaseItem, TestFileItem } from "../tests-preview/tests-preview";
import { endpointTarget, testTargets } from "./insight-target";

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

describe("endpointTarget", () => {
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
