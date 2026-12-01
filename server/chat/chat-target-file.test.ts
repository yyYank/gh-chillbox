import { describe, it, expect } from "vitest";
import { TARGET_FILE_MAX_CHARS, targetFileParts } from "./chat-target-file";

describe("targetFileParts", () => {
  // 対象ファイルを最初から渡して、読み取りの往復を1回減らすための部品
  it("対象ファイルの全文を行番号つきで untrusted タグに入れる", () => {
    const parts = targetFileParts("src/a.ts", "const a = 1;\nconst b = 2;\n", "abc");
    const text = parts.join("\n");
    expect(text).toContain("src/a.ts");
    expect(text).toContain('<untrusted-abc label="対象ファイル">');
    expect(text).toContain("1\tconst a = 1;\n2\tconst b = 2;");
  });

  it("ファイルを取れなかったときは何も入れない", () => {
    expect(targetFileParts("src/a.ts", null, "abc")).toEqual([]);
  });

  it("大きすぎるファイルは質問文が膨らむので入れない", () => {
    expect(targetFileParts("src/a.ts", "x".repeat(TARGET_FILE_MAX_CHARS + 1), "abc")).toEqual([]);
  });
});
