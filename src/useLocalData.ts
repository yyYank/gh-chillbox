import { useState, useCallback, useEffect } from "react";
import { appStorage } from "./app-storage";
import { mergePrKeyLists } from "./feature/pull-requests/multi-repo";

const ORDER_KEY = "gh-chillbox:pr-order";
const HIDDEN_KEY = "gh-chillbox:pr-hidden";
// 複数のリポジトリの PR を1つの一覧に混ぜるので、並び順と非表示は PR の鍵(owner/repo#番号)で保存する
const ORDER_KEYS_KEY = "gh-chillbox:pr-order-keys";
const HIDDEN_KEYS_KEY = "gh-chillbox:pr-hidden-keys";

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

// 鍵のキーがまだ無いときは、リポジトリごとに番号で保存していたデータを読み替えて保存する
export function loadPrKeys(keysKey: string, baseKey: string, repos: string[]): string[] {
  const raw = appStorage.getItem(keysKey);
  const keys = mergePrKeyLists(
    raw,
    repos.map((repo) => [repo, loadRepoScopedNumbers(baseKey, repo)]),
  );
  if (raw === null && repos.length > 0) {
    saveJson(keysKey, keys);
  }
  return keys;
}

function splitRepos(reposKey: string): string[] {
  return reposKey ? reposKey.split(",") : [];
}

export function usePrOrder(repos: string[]) {
  const reposKey = repos.join(",");
  const [order, setOrder] = useState<string[]>(() => loadPrKeys(ORDER_KEYS_KEY, ORDER_KEY, repos));

  // リポジトリの組が変わったときだけ読み直す
  useEffect(() => {
    setOrder(loadPrKeys(ORDER_KEYS_KEY, ORDER_KEY, splitRepos(reposKey)));
  }, [reposKey]);

  const reorder = useCallback((newOrder: string[]) => {
    setOrder(newOrder);
    saveJson(ORDER_KEYS_KEY, newOrder);
  }, []);

  const getRank = useCallback(
    (key: string): number | null => {
      const idx = order.indexOf(key);
      return idx === -1 ? null : idx + 1;
    },
    [order],
  );

  return { order, reorder, getRank };
}

export function useHiddenPrs(repos: string[]) {
  const reposKey = repos.join(",");
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(loadPrKeys(HIDDEN_KEYS_KEY, HIDDEN_KEY, repos)));

  // リポジトリの組が変わったときだけ読み直す
  useEffect(() => {
    setHidden(new Set(loadPrKeys(HIDDEN_KEYS_KEY, HIDDEN_KEY, splitRepos(reposKey))));
  }, [reposKey]);

  const hide = useCallback((key: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      next.add(key);
      saveJson(HIDDEN_KEYS_KEY, [...next]);
      return next;
    });
  }, []);

  const unhide = useCallback((key: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      next.delete(key);
      saveJson(HIDDEN_KEYS_KEY, [...next]);
      return next;
    });
  }, []);

  const isHidden = useCallback((key: string) => hidden.has(key), [hidden]);

  return { hide, unhide, isHidden, hiddenSet: hidden };
}
