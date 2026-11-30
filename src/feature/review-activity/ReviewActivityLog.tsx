import { type Activity, estimateReviewMs, formatDuration } from "./review-activity";

const KIND_LABELS: Record<Activity["kind"], string> = {
  "pr-select": "PRを選択",
  "pr-leave": "PRから離れた",
  "right-tab": "タブ切替",
  chat: "チャット質問",
  scroll: "スクロール",
  focus: "ウィンドウにフォーカス",
  blur: "ウィンドウからフォーカスが外れた",
};

export function ReviewActivityLog({ log }: { log: Activity[] }) {
  return (
    <div className="review-activity">
      <p className="review-activity-estimate">
        推定レビュー時間: {formatDuration(estimateReviewMs(log))}
        <span className="review-activity-note">（操作の間隔が5分以内の区間の合計）</span>
      </p>
      {log.length === 0 ? (
        <p className="pr-detail-empty">記録なし</p>
      ) : (
        <ul className="review-activity-list">
          {[...log].reverse().map((a, i) => (
            <li key={`${a.at}-${i}`}>
              <span className="pr-comment-date">{new Date(a.at).toLocaleString("ja-JP")}</span>{" "}
              {KIND_LABELS[a.kind] ?? a.kind}
              {a.detail && `（${a.detail}）`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
