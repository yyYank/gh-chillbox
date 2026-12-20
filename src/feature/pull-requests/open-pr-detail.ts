import type { PrRef } from "../../types";

type Open = (url: string, target: string) => unknown;

export function prDetailUrl(ref: PrRef): string {
  return `/pr-detail?${new URLSearchParams({ repo: ref.repo, id: String(ref.number) })}`;
}

// repo が無い古い URL(/pr-detail?id=<番号>)は、今のリポジトリの PR として開く
export function prRefFromSearch(search: string, currentRepo: string): PrRef | null {
  const params = new URLSearchParams(search);
  const repo = params.get("repo") ?? currentRepo;
  const number = Number(params.get("id"));
  if (!repo || !Number.isInteger(number) || number <= 0) {
    return null;
  }
  return { repo, number };
}

// 一覧から複数の PR を並べて見られるよう、PR 詳細はブラウザの別タブで開く
export function openPrDetailInNewTab(ref: PrRef, open: Open = (url, target) => window.open(url, target)) {
  open(prDetailUrl(ref), "_blank");
}
