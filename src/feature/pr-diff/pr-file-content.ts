// PR ブランチの先頭にあるファイルの全文を取得する
export async function fetchPrFileContent(repo: string, prNumber: number, path: string): Promise<string> {
  const params = new URLSearchParams({ repo, number: String(prNumber), path });
  const res = await fetch(`/api/pr-file-content?${params}`);
  const d = await res.json();
  if (!res.ok || d.error) {
    throw new Error(d.error ?? `API error: ${res.status}`);
  }
  return d.content;
}
