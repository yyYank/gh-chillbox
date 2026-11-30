import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { type Activity, type ActivityKind, shouldRecordScroll } from "./review-activity";

// 選択中の PR で起きた操作だけを server へ追記する。日時は server 側で付ける
export function useReviewActivity(
  repo: string,
  prNumber: number,
  active: boolean,
  rootRef: RefObject<HTMLElement | null>,
) {
  const [log, setLog] = useState<Activity[]>([]);
  const lastScrollRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ repo, number: String(prNumber) });
    fetch(`/api/review-activity?${params}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((d: Activity[]) => {
        if (!cancelled) {
          setLog(Array.isArray(d) ? d : []);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [repo, prNumber]);

  const record = useCallback(
    (kind: ActivityKind, detail?: string) => {
      fetch("/api/review-activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo, number: prNumber, kind, detail }),
        keepalive: true,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((a: Activity | null) => {
          if (a) {
            setLog((prev) => [...prev, a]);
          }
        })
        .catch(() => {});
    },
    [repo, prNumber],
  );

  useEffect(() => {
    if (!active) {
      return;
    }
    record("pr-select");
    const onFocus = () => record("focus");
    const onBlur = () => record("blur");
    // プログラムによるスクロール(自動スクロール等)を拾わないよう、scroll ではなくホイール操作を見る
    const onWheel = () => {
      const now = Date.now();
      if (shouldRecordScroll(lastScrollRef.current, now)) {
        lastScrollRef.current = now;
        record("scroll");
      }
    };
    const root = rootRef.current;
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    root?.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      root?.removeEventListener("wheel", onWheel);
      record("pr-leave");
    };
  }, [active, record, rootRef]);

  return { log, record };
}
