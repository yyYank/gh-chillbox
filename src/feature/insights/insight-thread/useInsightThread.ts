import { useState } from "react";
import { appendThreadMessage, loadThreads, removeThread, type ThreadMap } from "../../pr-diff/diff-thread-storage";
import type { ThreadMessage } from "../../pr-diff/diff-threads";
import { initSession, useSession } from "../../session-store/session-store";
import type { InsightTarget } from "./insight-target";

const AREA = "insight-threads";

// 質問に添える PR の情報
export type PrContext = { repo: string; prNumber: number; prTitle: string; prBody: string };

// Insight の1項目についての質問スレッド。会話がある項目は、開き直しても最初から表示する
export function useInsightThread({ repo, prNumber }: PrContext, target: InsightTarget) {
  const sessionKey = `${AREA}:${repo}:${prNumber}`;
  initSession(sessionKey, () => loadThreads<InsightTarget>(repo, prNumber, AREA));
  const [threads, setThreads] = useSession<ThreadMap<InsightTarget>>(sessionKey, {});
  // 差分/全部の切り替えで対象が変わったら入力欄を閉じるよう、開いた対象のキーで持つ
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const messages = threads[target.key]?.messages ?? [];

  return {
    messages,
    visible: pendingKey === target.key || messages.length > 0,
    start: () => setPendingKey(target.key),
    cancel: () => setPendingKey(null),
    append: (anchor: InsightTarget, msg: ThreadMessage) => {
      setThreads(appendThreadMessage(repo, prNumber, anchor, msg, AREA));
      setPendingKey(null);
    },
    remove: (key: string) => {
      setThreads(removeThread<InsightTarget>(repo, prNumber, key, AREA));
      fetch("/api/chat/session", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo, prNumber, threadKey: key }),
      }).catch(() => {});
    },
  };
}

export type InsightThreadState = ReturnType<typeof useInsightThread>;
