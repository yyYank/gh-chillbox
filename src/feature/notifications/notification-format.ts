import type { AppNotification } from "../../types";

export function formatType(reason: string): string {
  switch (reason) {
    case "mention":
      return "メンション";
    case "review_requested":
      return "レビュー依頼";
    case "assign":
      return "アサイン";
    case "author":
      return "作成者通知";
    case "comment":
      return "コメント";
    default:
      return "通知";
  }
}

export function formatMessage(n: AppNotification): string {
  switch (n.type) {
    case "mention":
      if (n.message) {
        return `PR#${n.prNumber} ${n.actor ? `@${n.actor}` : ""}: ${n.message}`;
      }
      return `PR#${n.prNumber}であなたがメンションされました`;
    case "review_requested":
      return `あなたがPR#${n.prNumber}のreviewerにアサインされました`;
    case "assign":
      return `あなたがPR#${n.prNumber}にアサインされました`;
    default:
      return `PR#${n.prNumber}: ${n.prTitle}`;
  }
}
