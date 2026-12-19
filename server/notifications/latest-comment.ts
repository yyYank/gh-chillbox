type NotificationSubject = { url: string; latest_comment_url: string | null };

// 通知の最新コメントを取りに行く gh api のパス。
// 状態の変更などでは latest_comment_url が PR 本体を指すので、コメントとしては扱わない
export function latestCommentPath(subject: NotificationSubject): string | null {
  if (!subject.latest_comment_url || subject.latest_comment_url === subject.url) {
    return null;
  }
  return subject.latest_comment_url.replace("https://api.github.com/", "");
}
