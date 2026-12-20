import { describe, expect, it } from "vitest";
import type { AppNotification } from "../../types";
import { formatDetail, formatHeadline } from "./notification-format";

const notification = (overrides: Partial<AppNotification>): AppNotification => ({
  id: "1",
  type: "comment",
  prNumber: 12,
  prTitle: "ログイン画面を直す",
  message: "",
  actor: "",
  createdAt: "2026-12-19T00:00:00.000Z",
  url: "https://github.com/owner/repo/pull/12",
  ...overrides,
});

describe("formatHeadline", () => {
  it("どの種類の通知でも、PR番号とタイトルを見出しにする", () => {
    for (const type of ["mention", "review_requested", "assign", "comment", "state_change"]) {
      expect(formatHeadline(notification({ type }))).toBe("PR#12 ログイン画面を直す");
    }
  });

  it("リポジトリが複数あるときは、見出しの先頭にリポジトリ名を出す", () => {
    expect(formatHeadline(notification({ repo: "o/a" }), true)).toBe("o/a PR#12 ログイン画面を直す");
  });

  it("リポジトリが1つのときは、リポジトリ名を出さない", () => {
    expect(formatHeadline(notification({ repo: "o/a" }), false)).toBe("PR#12 ログイン画面を直す");
  });

  it("リポジトリを持たない古い通知は、リポジトリ名を出さない", () => {
    expect(formatHeadline(notification({}), true)).toBe("PR#12 ログイン画面を直す");
  });
});

describe("formatDetail", () => {
  it("コメントがあれば、書いた人と本文を出す", () => {
    const n = notification({ type: "review_requested", actor: "alice", message: "見てください" });
    expect(formatDetail(n)).toBe("@alice: 見てください");
  });

  it("コメントがなければ、種類ごとの説明を出す", () => {
    expect(formatDetail(notification({ type: "review_requested" }))).toBe("あなたにレビューが依頼されました");
    expect(formatDetail(notification({ type: "assign" }))).toBe("あなたがアサインされました");
  });

  it("状態の変更では、マージやクローズといった結果を出す", () => {
    expect(formatDetail(notification({ type: "state_change", prState: "merged" }))).toBe("マージされました");
    expect(formatDetail(notification({ type: "state_change", prState: "closed" }))).toBe("クローズされました");
    expect(formatDetail(notification({ type: "state_change", prState: "open" }))).toBe("再オープンされました");
  });
});
