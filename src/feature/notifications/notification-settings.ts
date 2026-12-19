import type { AppNotification } from "../../types";

// 設定画面に並べる通知の種類。key は GitHub notifications API の reason
export const NOTIFICATION_CATEGORIES = [
  { key: "mention", label: "メンション" },
  { key: "team_mention", label: "チームへのメンション" },
  { key: "review_requested", label: "レビュー依頼" },
  { key: "assign", label: "アサイン" },
  { key: "comment", label: "コメント" },
  { key: "author", label: "作成者通知" },
  { key: "state_change", label: "状態の変更" },
  { key: "ci_activity", label: "CI" },
  { key: "subscribed", label: "ウォッチ中" },
  { key: "other", label: "その他" },
] as const;

export const DISABLED_TYPES_KEY = "gh-chillbox:notifications-disabled-types";

const knownKeys = new Set<string>(NOTIFICATION_CATEGORIES.map((c) => c.key));

export function categoryOf(reason: string): string {
  return knownKeys.has(reason) ? reason : "other";
}

export function filterVisibleNotifications(list: AppNotification[], disabled: Set<string>): AppNotification[] {
  return list.filter((n) => !disabled.has(categoryOf(n.type)));
}
