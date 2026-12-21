import { untrustedBlock } from "./untrusted";

export type InsightTarget = {
  key: string;
  // tests と endpoints は、一覧をまとめて質問するとき
  kind: "test" | "endpoint" | "tests" | "endpoints";
  // 複数のファイルにまたがるときは無し
  path?: string;
  title: string;
  detail: string;
  removed: boolean;
};

const HEADINGS: Record<InsightTarget["kind"], { heading: string; label: string }> = {
  test: { heading: "## 質問対象のテストケース", label: "テストケース" },
  endpoint: { heading: "## 質問対象の OpenAPI の endpoint", label: "endpoint" },
  tests: { heading: "## 質問対象のテストケース一覧", label: "テストケース一覧" },
  endpoints: { heading: "## 質問対象の OpenAPI の endpoint 一覧", label: "endpoint 一覧" },
};

// テスト名や endpoint は PR 作成者が書いた外部データなので、まとめて untrusted に入れる
export function insightTargetParts(target: InsightTarget, nonce: string): string[] {
  const { heading, label } = HEADINGS[target.kind];
  const isList = target.kind === "tests" || target.kind === "endpoints";
  const content = [target.path && `ファイル: ${target.path}`, `対象: ${target.title}`, target.detail]
    .filter(Boolean)
    .join("\n");
  return [
    heading,
    ...(isList
      ? [
          "一覧にあるものを漏れなく対象にし、名前だけで判断せず各ファイルの中身を読んで答える。名前が省略されたファイルは中身から拾う。removed は head に無いので gh pr diff で確認する",
        ]
      : []),
    ...(target.removed ? ["この対象はこのPRで削除されたため head には無い。変更前の内容は gh pr diff で確認する"] : []),
    untrustedBlock(label, content, nonce),
  ];
}
