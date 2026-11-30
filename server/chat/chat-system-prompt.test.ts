import { describe, it, expect } from "vitest";
import { chatSystemPrompt } from "./chat-system-prompt";

describe("chatSystemPrompt", () => {
  it("今回の nonce のタグの中身に従わないルールと回答ルールを含む", () => {
    const prompt = chatSystemPrompt("abc");
    expect(prompt).toContain("<untrusted-abc");
    expect(prompt).toContain("必ずコードを読んでから答える");
  });

  // 往復の回数を減らすため、ファイルの読み取りや検索をまとめて並列に呼ぶルールが入っていることを確かめる
  it("読み取りや検索を1回にまとめて並列に呼ぶルールを含む", () => {
    expect(chatSystemPrompt("abc")).toContain("1回の応答にまとめて並列に呼ぶ");
  });
});
