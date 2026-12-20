import { useCallback, useEffect, useState } from "react";
import type { ViewedStates } from "./diff-viewed";

export type PrViewed = {
  // viewed の状態が取れるまでは null
  pullRequestId: string | null;
  viewedStates: ViewedStates;
  // 先に画面の状態を変え、GitHub への反映に失敗したら元に戻す。反映できたかを返す
  setViewed: (path: string, viewed: boolean) => Promise<boolean>;
};

// GitHub の viewed の状態を取得し、付け外しを GitHub へ反映する
export function usePrViewed(repo: string, prNumber: number): PrViewed {
  const [pullRequestId, setPullRequestId] = useState<string | null>(null);
  const [viewedStates, setViewedStates] = useState<ViewedStates>({});

  useEffect(() => {
    setPullRequestId(null);
    setViewedStates({});
    const params = new URLSearchParams({ repo, number: String(prNumber) });
    fetch(`/api/pr-viewed?${params}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) {
          return;
        }
        setPullRequestId(data.pullRequestId);
        setViewedStates(data.states);
      })
      .catch(() => {});
  }, [repo, prNumber]);

  const setViewed = useCallback(
    (path: string, viewed: boolean): Promise<boolean> => {
      if (!pullRequestId) {
        return Promise.resolve(false);
      }
      const prevState = viewedStates[path];
      setViewedStates((s) => ({ ...s, [path]: viewed ? "VIEWED" : "UNVIEWED" }));
      return fetch("/api/pr-viewed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pullRequestId, path, viewed }),
      })
        .then((res) => {
          if (!res.ok) {
            throw new Error(`API error: ${res.status}`);
          }
          return true;
        })
        .catch(() => {
          setViewedStates((s) => ({ ...s, [path]: prevState }));
          return false;
        });
    },
    [pullRequestId, viewedStates],
  );

  return { pullRequestId, viewedStates, setViewed };
}
