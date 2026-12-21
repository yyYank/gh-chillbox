import { MessageSquarePlus } from "lucide-react";
import { DiffThreadView } from "../../pr-diff/DiffThreadView";
import type { InsightTarget } from "./insight-target";
import type { InsightThreadState, PrContext } from "./useInsightThread";

const SUBJECTS: Record<InsightTarget["kind"], string> = { test: "このテスト", endpoint: "この endpoint " };

export function InsightAskButton({ kind, thread }: { kind: InsightTarget["kind"]; thread: InsightThreadState }) {
  if (thread.visible) {
    return null;
  }
  const label = `${SUBJECTS[kind]}について質問`;
  return (
    <button type="button" className="insight-ask-btn" title={label} aria-label={label} onClick={thread.start}>
      <MessageSquarePlus size={14} />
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
      anchor={target}
      title={target.title}
      placeholder={`${SUBJECTS[target.kind]}について質問…`}
      target={{ insightTarget: target }}
      messages={thread.messages}
      {...pr}
      onAppend={thread.append}
      onDelete={thread.remove}
      onCancel={thread.cancel}
    />
  );
}
