import { parsePrKey, prKey } from "../../types";

function parseStringArray(raw: string | null): string[] | null {
  if (raw === null) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// 表示対象のリポジトリ。新しいキーが無いときは、1件だけ保存していた古いリポジトリを1件目として読み替える
export function loadRepos(raw: string | null, legacyRepo: string | null): string[] {
  const repos = parseStringArray(raw) ?? [legacyRepo ?? ""];
  return [...new Set(repos.map((r) => r.trim()).filter(Boolean))];
}

// リポジトリごとに取得し、指定した順にまとめる。1つが失敗しても他のリポジトリの結果は残す
export async function fetchAllRepos<T>(
  repos: string[],
  fetchOne: (repo: string) => Promise<T[]>,
): Promise<{ items: T[]; errors: string[] }> {
  const results = await Promise.allSettled(repos.map(fetchOne));
  const items: T[] = [];
  const errors: string[] = [];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") {
      items.push(...result.value);
    } else {
      const reason = result.reason instanceof Error ? result.reason.message : "取得に失敗しました";
      errors.push(`${repos[i]}: ${reason}`);
    }
  });
  return { items, errors };
}

// 並び順と非表示は、リポジトリをまたいで PR の鍵(owner/repo#番号)で保存する。
// 新しいキーが無いときは、リポジトリごとに番号で保存していたデータを鍵に読み替えてつなげる
export function mergePrKeyLists(raw: string | null, legacy: [string, number[]][]): string[] {
  const keys = parseStringArray(raw);
  if (keys !== null) {
    return keys.filter((k) => parsePrKey(k) !== null);
  }
  return legacy.flatMap(([repo, numbers]) => numbers.map((number) => prKey({ repo, number })));
}

// プルダウンでリポジトリを選ぶ・外す
export function toggleRepo(selected: string[], repo: string): string[] {
  return selected.includes(repo) ? selected.filter((r) => r !== repo) : [...selected, repo];
}
