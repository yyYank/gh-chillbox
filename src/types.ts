export type PR = {
  repo: string;
  number: number;
  title: string;
  author: { login: string; is_bot: boolean };
  reviewRequests: { login: string }[];
  url: string;
  state: string;
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Filter = "open" | "reviewer-me" | "closed" | "group-by-author" | "hidden";

export type AppNotification = {
  id: string;
  // どのリポジトリの通知か。リポジトリごとに取得するようになる前に保存した通知には無い
  repo?: string;
  type: string;
  prNumber: number;
  prTitle: string;
  message: string;
  actor: string;
  createdAt: string;
  url: string;
  prState?: "open" | "closed" | "merged";
};

// PR 番号はリポジトリ間で衝突するので、PR はリポジトリと番号の組で識別する
export type PrRef = { repo: string; number: number };

// 文字列の鍵は owner/repo#番号
export function prKey(ref: PrRef): string {
  return `${ref.repo}#${ref.number}`;
}

export function parsePrKey(key: string): PrRef | null {
  const match = /^(.+)#(\d+)$/.exec(key);
  if (!match) {
    return null;
  }
  const number = Number(match[2]);
  return number > 0 ? { repo: match[1], number } : null;
}
