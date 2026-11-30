import { ActivityHistory } from "./ActivityHistory";
import { type Activity, estimateReviewMs, formatDuration } from "./review-activity";

export function ReviewActivityLog({ log }: { log: Activity[] }) {
  return (
    <div className="review-activity">
      <p className="review-activity-estimate">
        推定レビュー時間: {formatDuration(estimateReviewMs(log))}
        <span className="review-activity-note">（操作の間隔が5分以内の区間の合計）</span>
      </p>
      <ActivityHistory log={log} />
    </div>
  );
}
