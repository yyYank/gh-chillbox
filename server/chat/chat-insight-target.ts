import { untrustedBlock } from "./untrusted";

export type InsightTarget = {
  key: string;
  kind: "test" | "endpoint";
  path: string;
  title: string;
  detail: string;
  removed: boolean;
};

const HEADINGS: Record<InsightTarget["kind"], { heading: string; label: string }> = {
  test: { heading: "## 質問対象のテストケース", label: "テストケース" },
  endpoint: { heading: "## 質問対象の OpenAPI の endpoint", label: "endpoint" },
};

// テスト名や endpoint は PR 作成者が書いた外部データなので、まとめて untrusted に入れる
export function insightTargetParts(target: InsightTarget, nonce: string): string[] {
  const { heading, label } = HEADINGS[target.kind];
  const content = [`ファイル: ${target.path}`, `対象: ${target.title}`, target.detail].filter(Boolean).join("\n");
  return [
    heading,
    ...(target.removed ? ["この対象はこのPRで削除されたため head には無い。変更前の内容は gh pr diff で確認する"] : []),
    untrustedBlock(label, content, nonce),
  ];
}
