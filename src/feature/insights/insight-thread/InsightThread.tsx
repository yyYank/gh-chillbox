import { MessageSquarePlus } from "lucide-react";
import { DiffThreadView } from "../../pr-diff/DiffThreadView";
import type { InsightTarget } from "./insight-target";
import { useInsightThread, type InsightThreadState, type PrContext } from "./useInsightThread";

const SUBJECTS: Record<InsightTarget["kind"], string> = {
  test: "このテスト",
  endpoint: "この endpoint ",
  tests: "全テスト",
  endpoints: "全 endpoint ",
};

function subjectOf({ kind, path }: InsightTarget): string {
  const isList = kind === "tests" || kind === "endpoints";
  const range = isList ? (path === undefined ? "表示中の" : "このファイルの") : "";
  return `${range}${SUBJECTS[kind]}`;
}

type AskButtonProps = { target: InsightTarget; thread: InsightThreadState; withText?: boolean };

export function InsightAskButton({ target, thread, withText = false }: AskButtonProps) {
  if (thread.visible) {
    return null;
  }
  const label = `${subjectOf(target)}について質問`;
  return (
    <button type="button" className="insight-ask-btn" title={label} aria-label={label} onClick={thread.start}>
      <MessageSquarePlus size={14} />
      {withText && label}
    </button>
  );
}

export function InsightThread({
  pr,
  target,
  thread,
}: {
  pr: PrContext;
  target: InsightTarget;
  thread: InsightThreadState;
}) {
  if (!thread.visible) {
    return null;
  }
  return (
    <DiffThreadView
      key={target.key}
      anchor={target}
      title={target.title}
      placeholder={`${subjectOf(target)}について質問…`}
      target={{ insightTarget: target }}
      messages={thread.messages}
      {...pr}
      onAppend={thread.append}
      onDelete={thread.remove}
      onCancel={thread.cancel}
    />
  );
}

// 一覧の上部に置く、表示中のものすべてについての質問
export function InsightAskAll({ pr, target }: { pr: PrContext; target: InsightTarget }) {
  const thread = useInsightThread(pr, target);
  return (
    <div className="insight-ask-all">
      <InsightAskButton target={target} thread={thread} withText />
      <InsightThread pr={pr} target={target} thread={thread} />
    </div>
  );
}
