import { useState, useCallback, useEffect } from "react";
import { appStorage } from "./app-storage";

const ORDER_KEY = "gh-chillbox:pr-order";
const HIDDEN_KEY = "gh-chillbox:pr-hidden";

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = appStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  try {
    appStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or unavailable
  }
}

// PR 番号はリポジトリ間で衝突するので、リポジトリごとのキーに保存する。
// リポジトリを含まない古いキーのデータは、初回の読み込みで今のリポジトリのものとして移す
export function loadRepoScopedNumbers(baseKey: string, repo: string): number[] {
  if (!repo) {
    return [];
  }
  const key = `${baseKey}:${repo}`;
  if (appStorage.getItem(key) === null) {
    const legacy = appStorage.getItem(baseKey);
    if (legacy !== null) {
      appStorage.setItem(key, legacy);
      appStorage.removeItem(baseKey);
    }
  }
  return loadJson<number[]>(key, []);
}

export function saveRepoScopedNumbers(baseKey: string, repo: string, value: number[]) {
  if (!repo) {
    return;
  }
  saveJson(`${baseKey}:${repo}`, value);
}

export function usePrOrder(repo: string) {
  const [order, setOrder] = useState<number[]>(() => loadRepoScopedNumbers(ORDER_KEY, repo));

  useEffect(() => {
    setOrder(loadRepoScopedNumbers(ORDER_KEY, repo));
  }, [repo]);

  const reorder = useCallback(
    (newOrder: number[]) => {
      setOrder(newOrder);
      saveRepoScopedNumbers(ORDER_KEY, repo, newOrder);
    },
    [repo],
  );

  const getRank = useCallback(
    (prNumber: number): number | null => {
      const idx = order.indexOf(prNumber);
      return idx === -1 ? null : idx + 1;
    },
    [order],
  );

  return { order, reorder, getRank };
}

export function useHiddenPrs(repo: string) {
  const [hidden, setHidden] = useState<Set<number>>(() => new Set(loadRepoScopedNumbers(HIDDEN_KEY, repo)));

  useEffect(() => {
    setHidden(new Set(loadRepoScopedNumbers(HIDDEN_KEY, repo)));
  }, [repo]);

  const hide = useCallback(
    (prNumber: number) => {
      setHidden((prev) => {
        const next = new Set(prev);
        next.add(prNumber);
        saveRepoScopedNumbers(HIDDEN_KEY, repo, [...next]);
        return next;
      });
    },
    [repo],
  );

  const unhide = useCallback(
    (prNumber: number) => {
      setHidden((prev) => {
        const next = new Set(prev);
        next.delete(prNumber);
        saveRepoScopedNumbers(HIDDEN_KEY, repo, [...next]);
        return next;
      });
    },
    [repo],
  );

  const isHidden = useCallback((prNumber: number) => hidden.has(prNumber), [hidden]);

  return { hide, unhide, isHidden, hiddenSet: hidden };
}
