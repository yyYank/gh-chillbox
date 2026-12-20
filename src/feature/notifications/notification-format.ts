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

// リポジトリが複数あるときだけ、どのリポジトリの通知かを見出しに出す
export function formatHeadline(n: AppNotification, withRepo = false): string {
  const headline = `PR#${n.prNumber} ${n.prTitle}`;
  return withRepo && n.repo ? `${n.repo} ${headline}` : headline;
}

function formatStateChange(n: AppNotification): string {
  switch (n.prState) {
    case "merged":
      return "マージされました";
    case "closed":
      return "クローズされました";
    default:
      return "再オープンされました";
  }
}

// 見出しの下に出す「何が起きたか」。コメントが取れていれば本文を優先する
export function formatDetail(n: AppNotification): string {
  if (n.message) {
    return n.actor ? `@${n.actor}: ${n.message}` : n.message;
  }
  switch (n.type) {
    case "mention":
      return "あなたがメンションされました";
    case "team_mention":
      return "あなたのチームがメンションされました";
    case "review_requested":
      return "あなたにレビューが依頼されました";
    case "assign":
      return "あなたがアサインされました";
    case "comment":
      return "新しいコメントがあります";
    case "author":
      return "あなたのPRに動きがありました";
    case "state_change":
      return formatStateChange(n);
    case "subscribed":
      return "ウォッチ中のPRに動きがありました";
    default:
      return "";
  }
}
