import { describe, it, expect } from "vitest";
import { toMarkdown, toTsv } from "./overview-export";
import type { OverviewRow } from "./overview";

const row: OverviewRow = {
  repo: "owner/repo",
  number: 12,
  estimateMs: 65_500,
  count: 3,
  lastAt: "2026-11-30T00:02:00.000Z",
};
const keepIso = (iso: string) => iso;

describe("toMarkdown", () => {
  it("一覧と同じ列の Markdown の表になり、PR は GitHub へのリンクになる", () => {
    expect(toMarkdown([row], { "owner/repo:12": "タイトル" }, keepIso)).toBe(
      [
        "| リポジトリ | PR | タイトル | 推定時間 | 操作数 | 最後の操作 |",
        "| --- | --- | --- | --- | --- | --- |",
        "| owner/repo | [#12](https://github.com/owner/repo/pull/12) | タイトル | 1分5秒 | 3 | 2026-11-30T00:02:00.000Z |",
      ].join("\n"),
    );
  });

  it("タイトルの | と改行で表が崩れないようにする", () => {
    const md = toMarkdown([row], { "owner/repo:12": "a|b\nc" }, keepIso);
    expect(md.split("\n")[2]).toContain("| a\\|b c |");
  });

  it("タイトルが取れていないときは空欄にする", () => {
    expect(toMarkdown([row], {}, keepIso).split("\n")[2]).toContain("|  | 1分5秒 |");
  });
});

describe("toTsv", () => {
  it("推定時間は秒の数値で出す", () => {
    expect(toTsv([row], { "owner/repo:12": "タイトル" }, keepIso)).toBe(
      [
        "リポジトリ\tPR\tタイトル\t推定時間(秒)\t操作数\t最後の操作",
        "owner/repo\t12\tタイトル\t65\t3\t2026-11-30T00:02:00.000Z",
      ].join("\n"),
    );
  });

  it("タイトルのタブと改行は空白に置き換える", () => {
    expect(toTsv([row], { "owner/repo:12": "a\tb\nc" }, keepIso).split("\n")[1]).toContain("\ta b c\t");
  });
});
