import { parsePrKey, prKey } from "../../types";

export function addTab<T>(tabs: T[], prNumber: T): T[] {
  return tabs.includes(prNumber) ? tabs : [...tabs, prNumber];
}

// 表示中のタブを閉じたときは右隣、なければ左隣に移る
export function closeTab<T>(tabs: T[], prNumber: T, active: T | null): { tabs: T[]; active: T | null } {
  const index = tabs.indexOf(prNumber);
  const next = tabs.filter((n) => n !== prNumber);
  if (active !== prNumber) {
    return { tabs: next, active };
  }
  return { tabs: next, active: next[index] ?? next[index - 1] ?? null };
}

export function moveTab<T>(tabs: T[], from: T, to: T): T[] {
  const fromIndex = tabs.indexOf(from);
  const toIndex = tabs.indexOf(to);
  if (fromIndex === -1 || toIndex === -1) {
    return tabs;
  }
  const next = [...tabs];
  next.splice(fromIndex, 1);
  next.splice(toIndex, 0, from);
  return next;
}

export function tabTooltip(title: string | undefined, memo: string | undefined): string {
  return [title, memo && `メモ: ${memo}`].filter(Boolean).join("\n");
}

// スマホではタブのタイトルが省略されるので、押したときに番号とタイトルを全文で見せる
export function tabToastText(prNumber: number, title: string | undefined): string {
  return title ? `#${prNumber} ${title}` : `#${prNumber}`;
}

export function parseTabs(raw: string | null): number[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n): n is number => Number.isInteger(n) && n > 0) : [];
  } catch {
    return [];
  }
}

export function closeTabs<T>(tabs: T[], prNumbers: T[], active: T | null): { tabs: T[]; active: T | null } {
  return prNumbers.reduce((acc, n) => (acc.tabs.includes(n) ? closeTab(acc.tabs, n, acc.active) : acc), {
    tabs,
    active,
  });
}

export async function fetchClosedPrs(repo: string, prNumbers: number[]): Promise<number[]> {
  const params = new URLSearchParams({ repo, numbers: prNumbers.join(",") });
  const res = await fetch(`/api/closed-prs?${params}`);
  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }
  const data = await res.json();
  return data.closed;
}

export function closeConfirmMessage(count: number): string {
  return `close・merge 済みの PR ${count}件のタブを閉じます`;
}

// タブはリポジトリをまたいで並べるので、PR の鍵(owner/repo#番号)で保存する。
// 新しいキーが無いときは、リポジトリ単位で番号だけを保存していた古いタブを今のリポジトリのものとして読み替える
export function loadTabKeys(raw: string | null, legacyRaw: string | null, repo: string): string[] {
  if (raw === null) {
    return repo ? parseTabs(legacyRaw).map((number) => prKey({ repo, number })) : [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((k): k is string => typeof k === "string" && parsePrKey(k) !== null)
      : [];
  } catch {
    return [];
  }
}
