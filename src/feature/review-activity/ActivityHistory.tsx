import { type Activity, describeActivity } from "./review-activity";

// 新しい操作が上に来るように並べる
export function ActivityHistory({ log }: { log: Activity[] }) {
  if (log.length === 0) {
    return <p className="pr-detail-empty">記録なし</p>;
  }
  return (
    <ul className="review-activity-list">
      {[...log].reverse().map((a, i) => (
        <li key={`${a.at}-${i}`}>
          <span className="pr-comment-date">{new Date(a.at).toLocaleString("ja-JP")}</span> {describeActivity(a)}
        </li>
      ))}
    </ul>
  );
}
