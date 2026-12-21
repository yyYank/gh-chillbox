import type { ApiEndpoint } from "../api-preview/api-preview";
import type { TestCaseItem, TestFileItem } from "../tests-preview/tests-preview";

// server/chat/chat-insight-target.ts の InsightTarget と同じ形（/api/chat の insightTarget）
export type InsightTarget = {
  key: string;
  kind: "test" | "endpoint";
  path: string;
  title: string;
  detail: string;
  removed: boolean;
};

// 行番号は PR の更新でずれるのでキーに入れず、名前で特定する。同じ名前のテストは出現順で区別する
export function testTargets(files: TestFileItem[]): Map<TestCaseItem, InsightTarget> {
  const targets = new Map<TestCaseItem, InsightTarget>();
  for (const f of files) {
    const seen = new Map<string, number>();
    for (const c of f.cases) {
      const id = JSON.stringify([f.path, c.kind, ...c.names]);
      const n = seen.get(id) ?? 0;
      seen.set(id, n + 1);
      const removed = c.change === "removed";
      targets.set(c, {
        key: `insight:test:${id}#${n}`,
        kind: "test",
        path: f.path,
        title: c.names.join(" > "),
        detail: [`種類: ${c.kind}`, `変化: ${c.change}`, `${removed ? "変更前の" : ""}行番号: ${c.line}`].join("\n"),
        removed,
      });
    }
  }
  return targets;
}

export function endpointTarget(specPath: string, e: ApiEndpoint): InsightTarget {
  const title = `${e.method} ${e.path}`;
  return {
    key: `insight:endpoint:${JSON.stringify([specPath, title])}`,
    kind: "endpoint",
    path: specPath,
    title,
    detail: [
      `変化: ${e.change}`,
      ...(e.operationId ? [`operationId: ${e.operationId}`] : []),
      ...(e.changedParts.length > 0 ? [`変更箇所: ${e.changedParts.join(", ")}`] : []),
    ].join("\n"),
    removed: e.change === "removed",
  };
}
