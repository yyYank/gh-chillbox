import { describe, it, expect, vi } from "vitest";
import { appStorage, initAppStorage } from "./app-storage";
import { loadPrKeys, loadRepoScopedNumbers, saveRepoScopedNumbers } from "./useLocalData";

async function initStorage(stored: Record<string, string>) {
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init ? {} : stored)));
  await initAppStorage({ fetch, legacy: { length: 0, key: () => null, getItem: () => null } });
}

describe("loadRepoScopedNumbers", () => {
  it("番号だけの古いデータは、今のリポジトリのキーへ移して読む", async () => {
    await initStorage({ "gh-chillbox:pr-order": "[3,1,2]" });

    expect(loadRepoScopedNumbers("gh-chillbox:pr-order", "o/a")).toEqual([3, 1, 2]);
    expect(appStorage.getItem("gh-chillbox:pr-order:o/a")).toBe("[3,1,2]");
    expect(appStorage.getItem("gh-chillbox:pr-order")).toBeNull();
  });

  it("別のリポジトリの同じ番号は混ざらない", async () => {
    await initStorage({});
    saveRepoScopedNumbers("gh-chillbox:pr-hidden", "o/a", [7]);

    expect(loadRepoScopedNumbers("gh-chillbox:pr-hidden", "o/a")).toEqual([7]);
    expect(loadRepoScopedNumbers("gh-chillbox:pr-hidden", "o/b")).toEqual([]);
  });

  it("リポジトリのキーがすでにあるときは、古いデータを読まない", async () => {
    await initStorage({ "gh-chillbox:pr-order": "[9]", "gh-chillbox:pr-order:o/a": "[1]" });

    expect(loadRepoScopedNumbers("gh-chillbox:pr-order", "o/a")).toEqual([1]);
  });

  it("リポジトリが空のときは、古いデータを移さず空を返す", async () => {
    await initStorage({ "gh-chillbox:pr-order": "[3]" });

    expect(loadRepoScopedNumbers("gh-chillbox:pr-order", "")).toEqual([]);
    expect(appStorage.getItem("gh-chillbox:pr-order")).toBe("[3]");
  });
});

describe("loadPrKeys", () => {
  it("リポジトリごとの番号は、PR の鍵として1つにまとめて保存し直す", async () => {
    await initStorage({ "gh-chillbox:pr-order": "[3]", "gh-chillbox:pr-order:o/b": "[3,1]" });

    expect(loadPrKeys("gh-chillbox:pr-order-keys", "gh-chillbox:pr-order", ["o/a", "o/b"])).toEqual([
      "o/a#3",
      "o/b#3",
      "o/b#1",
    ]);
    expect(appStorage.getItem("gh-chillbox:pr-order-keys")).toBe('["o/a#3","o/b#3","o/b#1"]');
  });
});
