import { describe, expect, it } from "vitest";
import { latestCommentPath } from "./latest-comment";

const prUrl = "https://api.github.com/repos/owner/repo/pulls/12";

describe("latestCommentPath", () => {
  it("コメントのURLがあれば、通知の種類に関係なく取得先にする", () => {
    const subject = { url: prUrl, latest_comment_url: "https://api.github.com/repos/owner/repo/issues/comments/99" };
    expect(latestCommentPath(subject)).toBe("repos/owner/repo/issues/comments/99");
  });

  it("URLがPR本体を指すとき(状態の変更など)は、コメントではないので取得しない", () => {
    expect(latestCommentPath({ url: prUrl, latest_comment_url: prUrl })).toBeNull();
  });

  it("URLが無いときは取得しない", () => {
    expect(latestCommentPath({ url: prUrl, latest_comment_url: null })).toBeNull();
  });
});
