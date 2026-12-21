import type { ApiEndpoint } from "../api-preview/api-preview";
import type { Scope } from "../scope-preview/useScopedFetch";
import type { TestCaseItem, TestFileItem } from "../tests-preview/tests-preview";

// server/chat/chat-insight-target.ts の InsightTarget と同じ形（/api/chat の insightTarget）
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

// 質問文が膨らみすぎないよう、一覧に名前を載せるのはここまで。超えるファイルはパスと件数だけにする
export const MAX_LISTED_ITEMS = 500;

const SCOPE_LABELS: Record<Scope, string> = { changed: "差分", all: "全部" };

type ListedFile = { path: string; items: string[] };

function listDetail(files: ListedFile[]): string {
  let listed = 0;
  return files
    .flatMap(({ path, items }) => {
      if (listed + items.length > MAX_LISTED_ITEMS) {
        return [`${path}（${items.length}件。名前は省略）`];
      }
      listed += items.length;
      return [path, ...items.map((item) => `- ${item}`)];
    })
    .join("\n");
}

// path を渡すとそのファイルだけ、渡さなければ表示中の全ファイルについての質問になる
function groupTarget(
  kind: "tests" | "endpoints",
  subject: string,
  files: ListedFile[],
  scope: Scope,
  path?: string,
): InsightTarget {
  return {
    key: `insight:${kind}:${JSON.stringify(path === undefined ? [scope] : [scope, path])}`,
    kind,
    path,
    title: `${path === undefined ? "" : `${path} の`}${subject}（${SCOPE_LABELS[scope]}）`,
    detail: listDetail(files),
    removed: false,
  };
}

export function testGroupTarget(files: TestFileItem[], scope: Scope, path?: string): InsightTarget {
  const listed = files.map((f) => ({
    path: f.path,
    items: f.cases.map((c) => {
      const line = `${c.change === "removed" ? "変更前の " : ""}L${c.line}`;
      return `[${c.kind}] ${c.names.join(" > ")}（${line}、${c.change}）`;
    }),
  }));
  return groupTarget("tests", "全テスト", listed, scope, path);
}

export function endpointGroupTarget(
  files: { path: string; endpoints: ApiEndpoint[] }[],
  scope: Scope,
  path?: string,
): InsightTarget {
  const listed = files.map((f) => ({
    path: f.path,
    items: f.endpoints.map((e) => {
      const parts = e.changedParts.length > 0 ? `: ${e.changedParts.join(", ")}` : "";
      return `${e.method} ${e.path}（${e.change}${parts}）`;
    }),
  }));
  return groupTarget("endpoints", "全 endpoint", listed, scope, path);
}
