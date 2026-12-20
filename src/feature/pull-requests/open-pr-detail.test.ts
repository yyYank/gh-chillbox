import { describe, expect, it, vi } from "vitest";
import { openPrDetailInNewTab, prDetailUrl, prRefFromSearch } from "./open-pr-detail";

describe("openPrDetailInNewTab", () => {
  it("PR詳細のURLを別タブ(_blank)で開く", () => {
    const open = vi.fn();
    openPrDetailInNewTab({ repo: "o/a", number: 42 }, open);
    expect(open).toHaveBeenCalledWith("/pr-detail?repo=o%2Fa&id=42", "_blank");
  });
});

describe("prDetailUrl", () => {
  it("リポジトリと番号を URL に含める", () => {
    expect(prDetailUrl({ repo: "o/a", number: 7 })).toBe("/pr-detail?repo=o%2Fa&id=7");
  });
});

describe("prRefFromSearch", () => {
  it("URL のリポジトリと番号から PR を識別する", () => {
    expect(prRefFromSearch("?repo=o%2Fb&id=7", "o/a")).toEqual({ repo: "o/b", number: 7 });
  });

  it("repo が無い古い URL は、今のリポジトリの PR として開く", () => {
    expect(prRefFromSearch("?id=7", "o/a")).toEqual({ repo: "o/a", number: 7 });
  });

  it("番号が無いか、リポジトリが決まらないときは null を返す", () => {
    expect(prRefFromSearch("?repo=o%2Fa", "o/a")).toBeNull();
    expect(prRefFromSearch("?id=7", "")).toBeNull();
    expect(prRefFromSearch("?id=abc", "o/a")).toBeNull();
  });
});
