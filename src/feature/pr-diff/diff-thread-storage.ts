import type { ThreadAnchor, ThreadMessage } from "./diff-threads";
import { appStorage } from "../../app-storage";

export type ThreadMap<A = ThreadAnchor> = Record<string, A & { messages: ThreadMessage[] }>;

// diff の行と Insight の項目で、会話の保存先を分ける
export type ThreadArea = "diff-threads" | "insight-threads";

function storageKey(repo: string, prNumber: number, area: ThreadArea) {
  return `gh-chillbox:${area}:${repo}:${prNumber}`;
}

export function loadThreads<A = ThreadAnchor>(
  repo: string,
  prNumber: number,
  area: ThreadArea = "diff-threads",
): ThreadMap<A> {
  try {
    const raw = appStorage.getItem(storageKey(repo, prNumber, area));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveThreads<A>(repo: string, prNumber: number, area: ThreadArea, threads: ThreadMap<A>) {
  try {
    appStorage.setItem(storageKey(repo, prNumber, area), JSON.stringify(threads));
  } catch {}
}

// Diff タブを離れている間に回答が返っても失わないよう、state ではなく localStorage を正とする
export function appendThreadMessage<A extends { key: string }>(
  repo: string,
  prNumber: number,
  anchor: A,
  msg: ThreadMessage,
  area: ThreadArea = "diff-threads",
): ThreadMap<A> {
  const threads = loadThreads<A>(repo, prNumber, area);
  const current = threads[anchor.key] ?? { ...anchor, messages: [] };
  const next = { ...threads, [anchor.key]: { ...current, messages: [...current.messages, msg] } };
  saveThreads(repo, prNumber, area, next);
  return next;
}

export function removeThread<A = ThreadAnchor>(
  repo: string,
  prNumber: number,
  key: string,
  area: ThreadArea = "diff-threads",
): ThreadMap<A> {
  const { [key]: _removed, ...rest } = loadThreads<A>(repo, prNumber, area);
  saveThreads(repo, prNumber, area, rest as ThreadMap<A>);
  return rest;
}
