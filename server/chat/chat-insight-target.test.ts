import { describe, it, expect } from "vitest";
import { insightTargetParts } from "./chat-insight-target";

const target = {
  key: "insight:test:a",
  kind: "test" as const,
  path: "src/a.test.ts",
  title: "sum > 足し算",
  detail: "行番号: 12",
  removed: false,
};

describe("insightTargetParts", () => {
  it("テストのパス・名前・詳細を untrusted タグに入れる", () => {
    const text = insightTargetParts(target, "abc").join("\n");
    expect(text).toContain("## 質問対象のテストケース");
    expect(text).toContain(
      '<untrusted-abc label="テストケース">\nファイル: src/a.test.ts\n対象: sum > 足し算\n行番号: 12\n</untrusted-abc>',
    );
  });

  it("endpoint は endpoint として渡す", () => {
    const text = insightTargetParts({ ...target, kind: "endpoint", title: "GET /users" }, "abc").join("\n");
    expect(text).toContain("## 質問対象の OpenAPI の endpoint");
    expect(text).toContain("対象: GET /users");
  });

  it("まとめての質問は一覧として渡し、漏れなく確認するよう伝える", () => {
    const group = { ...target, kind: "tests" as const, path: undefined, title: "全テスト（差分）", detail: "- x" };
    const text = insightTargetParts(group, "abc").join("\n");
    expect(text).toContain("## 質問対象のテストケース一覧");
    expect(text).toContain("漏れなく");
    expect(text).toContain("対象: 全テスト（差分）\n- x");
    expect(text).not.toContain("ファイル: undefined");
  });

  it("削除されたものは head に無く、変更前の情報だと伝える", () => {
    const text = insightTargetParts({ ...target, removed: true }, "abc").join("\n");
    expect(text).toContain("このPRで削除されたため head には無い");
    expect(insightTargetParts(target, "abc").join("\n")).not.toContain("削除された");
  });
});
