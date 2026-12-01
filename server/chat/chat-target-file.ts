import { untrustedBlock } from "./untrusted";

// これより大きいファイルは質問文が膨らみすぎるので入れず、必要な部分だけ読ませる
export const TARGET_FILE_MAX_CHARS = 60_000;

// diff 行の質問では対象ファイルをほぼ必ず読むので、最初から質問文に入れて読み取りの往復を減らす
export function targetFileParts(path: string, content: string | null, nonce: string): string[] {
  if (content === null || content.length > TARGET_FILE_MAX_CHARS) {
    return [];
  }
  const numbered = content
    .replace(/\n$/, "")
    .split("\n")
    .map((line, i) => `${i + 1}\t${line}`)
    .join("\n");
  return [
    `## 質問対象のファイル全文（${path}、PRのhead時点、行番号つき。このファイルは読み直さなくてよい）`,
    untrustedBlock("対象ファイル", numbered, nonce),
  ];
}
