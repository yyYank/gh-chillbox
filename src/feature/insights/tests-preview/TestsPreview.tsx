import { useMemo } from "react";
import {
  summarize,
  visibleTestFiles,
  type CategorySummary,
  type TestCaseChange,
  type TestCaseItem,
  type TestCategory,
  type TestFileItem,
} from "./tests-preview";
import { useScopedFetch, type Scope } from "../scope-preview/useScopedFetch";
import { ScopeToggle } from "../scope-preview/ScopeToggle";
import { InsightAskAll, InsightAskButton, InsightThread } from "../insight-thread/InsightThread";
import { testGroupTarget, testTargets, type InsightTarget } from "../insight-thread/insight-target";
import { useInsightThread, type PrContext } from "../insight-thread/useInsightThread";

const CHANGE_LABELS: Record<Exclude<TestCaseChange, "unchanged">, string> = {
  added: "追加",
  modified: "変更",
  removed: "削除",
};

const CATEGORY_LABELS: Record<TestCategory, string> = { unit: "Unit", e2e: "E2E" };

export function TestsPreview(pr: PrContext) {
  const { repo, prNumber } = pr;
  const current = useScopedFetch<TestFileItem>("test-cases", "files", repo, prNumber);
  const scope = current.scope;
  const files = current.data && visibleTestFiles(current.data, scope);
  const summary = current.data && summarize(current.data);
  // 絞り込みで同じ名前のテストの順番が変わらないよう、絞り込む前の一覧から作る
  const targets = useMemo(() => testTargets(current.data ?? []), [current.data]);

  return (
    <div className="api-preview">
      <ScopeToggle scope={scope} onChange={current.setScope} />

      {current.loading && <div className="api-preview-empty">読み込み中…</div>}
      {current.error && <div className="error">{current.error}</div>}
      {summary && (
        <div className="tests-summary">
          {(["unit", "e2e"] as const).map((c) => (
            <SummaryRow key={c} label={CATEGORY_LABELS[c]} summary={summary[c]} />
          ))}
        </div>
      )}
      {files && files.length > 0 && <InsightAskAll pr={pr} target={testGroupTarget(files, scope)} />}
      {files?.length === 0 && (
        <div className="api-preview-empty">
          {scope === "changed" ? "この PR でテストケースの変更はありません" : "テストファイルが見つかりません"}
        </div>
      )}
      {files &&
        (["unit", "e2e"] as const).map((category) => {
          const inCategory = files.filter((f) => f.category === category);
          if (inCategory.length === 0) {
            return null;
          }
          return (
            <div key={category} className="api-tag-group">
              <div className="api-tag">{CATEGORY_LABELS[category]}</div>
              {inCategory.map((f) => (
                <TestFileView key={f.path} file={f} scope={scope} pr={pr} targets={targets} />
              ))}
            </div>
          );
        })}
    </div>
  );
}

function SummaryRow({ label, summary }: { label: string; summary: CategorySummary }) {
  return (
    <div className="tests-summary-row">
      <span className="tests-summary-label">{label}</span>
      <span className="api-badge change-added">+{summary.added}</span>
      <span className="api-badge change-modified">~{summary.modified}</span>
      <span className="api-badge change-removed">-{summary.removed}</span>
      <span className="api-muted">全 {summary.total} 件</span>
    </div>
  );
}

type TestFileViewProps = {
  file: TestFileItem;
  scope: Scope;
  pr: PrContext;
  targets: Map<TestCaseItem, InsightTarget>;
};

function TestFileView({ file, scope, pr, targets }: TestFileViewProps) {
  const fileTarget = testGroupTarget([file], scope, file.path);
  const thread = useInsightThread(pr, fileTarget);
  return (
    <section className="api-spec">
      <header className="api-spec-header">
        <span className="api-spec-path">{file.path}</span>
        <span className="api-badge">{file.framework}</span>
        <InsightAskButton target={fileTarget} thread={thread} />
      </header>
      <InsightThread pr={pr} target={fileTarget} thread={thread} />
      <ul className="tests-cases">
        {file.cases.map((c) => {
          const target = targets.get(c);
          return (
            target && <TestCaseView key={target.key} item={c} fullPath={scope === "changed"} pr={pr} target={target} />
          );
        })}
      </ul>
    </section>
  );
}

type TestCaseViewProps = { item: TestCaseItem; fullPath: boolean; pr: PrContext; target: InsightTarget };

// 差分モードでは親の describe が隠れることがあるので、名前をパスごと表示する
function TestCaseView({ item: c, fullPath, pr, target }: TestCaseViewProps) {
  const thread = useInsightThread(pr, target);
  const name = fullPath ? c.names.join(" > ") : c.names[c.names.length - 1];
  const indent = fullPath ? 0 : c.names.length - 1;
  return (
    <>
      <li className={`tests-case change-${c.change}`} style={{ paddingLeft: `${indent * 16}px` }}>
        <span className="godoc-kind">{c.kind}</span>
        <span className={`tests-case-name${c.change === "removed" ? " deprecated" : ""}${c.dynamic ? " dynamic" : ""}`}>
          {name}
        </span>
        {c.change !== "unchanged" && <span className={`api-badge change-${c.change}`}>{CHANGE_LABELS[c.change]}</span>}
        {c.modifiers.map((m) => (
          <span key={m} className="api-badge">
            {m}
          </span>
        ))}
        {c.dynamic && (
          <span className="api-badge" title="名前が実行時に決まります">
            dynamic
          </span>
        )}
        <span className="api-muted">L{c.line}</span>
        <InsightAskButton target={target} thread={thread} />
      </li>
      {thread.visible && (
        <li>
          <InsightThread pr={pr} target={target} thread={thread} />
        </li>
      )}
    </>
  );
}
