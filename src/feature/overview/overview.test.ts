import { describe, it, expect } from "vitest";
import { summarizeOverview } from "./overview";

describe("summarizeOverview", () => {
  it("リポジトリとPR番号ごとに、推定時間・件数・最後の操作日時をまとめる", () => {
    const rows = summarizeOverview({
      "owner/repo:12": [
        { at: "2026-11-30T00:00:00.000Z", kind: "pr-select" },
        { at: "2026-11-30T00:02:00.000Z", kind: "chat" },
      ],
    });
    expect(rows).toEqual([
      { repo: "owner/repo", number: 12, estimateMs: 120_000, count: 2, lastAt: "2026-11-30T00:02:00.000Z" },
    ]);
  });

  it("最後に操作した日時が新しい順に並べる", () => {
    const rows = summarizeOverview({
      "a/old:1": [{ at: "2026-11-29T00:00:00.000Z", kind: "pr-select" }],
      "b/new:2": [{ at: "2026-11-30T00:00:00.000Z", kind: "pr-select" }],
    });
    expect(rows.map((r) => r.repo)).toEqual(["b/new", "a/old"]);
  });

  it("ログが空のPRやキーの形が違うものは表示しない", () => {
    expect(
      summarizeOverview({ "owner/repo:1": [], broken: [{ at: "2026-11-30T00:00:00.000Z", kind: "chat" }] }),
    ).toEqual([]);
  });
});
