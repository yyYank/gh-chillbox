import type { AppNotification } from "../../types";

// 設定画面に並べる通知の種類。key は GitHub notifications API の reason
export const NOTIFICATION_CATEGORIES = [
  { key: "mention", label: "メンション", description: "コメントなどで自分が @ユーザー名 で呼ばれたとき" },
  {
    key: "team_mention",
    label: "チームへのメンション",
    description: "自分が入っているチームが @組織名/チーム名 で呼ばれたとき",
  },
  { key: "review_requested", label: "レビュー依頼", description: "自分か自分のチームがPRのレビュアーに指定されたとき" },
  { key: "assign", label: "アサイン", description: "自分がIssueやPRの担当者(Assignee)にされたとき" },
  {
    key: "comment",
    label: "コメント",
    description: "自分がコメントしたことのあるIssueやPRに、新しいコメントが付いたとき",
  },
  { key: "author", label: "作成者通知", description: "自分が作ったIssueやPRに、コメントなどの動きがあったとき" },
  { key: "state_change", label: "状態の変更", description: "自分がIssueやPRをクローズ・再オープン・マージしたとき" },
  {
    key: "ci_activity",
    label: "CI",
    description: "自分が起動したGitHub Actionsのワークフローが終わったとき(失敗など)",
  },
  {
    key: "subscribed",
    label: "ウォッチ中",
    description: "Watchしているリポジトリや、購読(Subscribe)中のIssue・PRに動きがあったとき",
  },
  { key: "other", label: "その他", description: "上のどれにも当てはまらない通知(セキュリティ警告、招待など)" },
] as const;

export const DISABLED_TYPES_KEY = "gh-chillbox:notifications-disabled-types";

const knownKeys = new Set<string>(NOTIFICATION_CATEGORIES.map((c) => c.key));

export function categoryOf(reason: string): string {
  return knownKeys.has(reason) ? reason : "other";
}

export function filterVisibleNotifications(list: AppNotification[], disabled: Set<string>): AppNotification[] {
  return list.filter((n) => !disabled.has(categoryOf(n.type)));
}
