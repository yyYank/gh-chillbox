import { describe, it, expect } from "vitest";
import { isBotLogin } from "./bot-login";

describe("isBotLogin", () => {
  it("Actions からのコメントの投稿者 github-actions は bot とみなす", () => {
    expect(isBotLogin("github-actions")).toBe(true);
  });

  it("末尾が [bot] の login は bot とみなす", () => {
    expect(isBotLogin("github-actions[bot]")).toBe(true);
    expect(isBotLogin("dependabot[bot]")).toBe(true);
  });

  it("一覧の作成者のように app/ で始まる login は bot とみなす", () => {
    expect(isBotLogin("app/github-actions")).toBe(true);
  });

  it("普通のユーザーは bot とみなさない", () => {
    expect(isBotLogin("yyYank")).toBe(false);
  });
});
