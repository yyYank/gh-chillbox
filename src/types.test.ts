import { describe, it, expect } from "vitest";
import { parsePrKey, prKey } from "./types";

describe("prKey / parsePrKey", () => {
  it("リポジトリと番号を owner/repo#番号 の鍵にする", () => {
    expect(prKey({ repo: "o/a", number: 12 })).toBe("o/a#12");
  });

  it("鍵の変換と逆変換が往復で一致する", () => {
    const ref = { repo: "yyYank/gh-chillbox", number: 345 };
    expect(parsePrKey(prKey(ref))).toEqual(ref);
  });

  it("形の合わない鍵は null を返す", () => {
    expect(parsePrKey("o/a")).toBeNull();
    expect(parsePrKey("o/a#x")).toBeNull();
    expect(parsePrKey("#3")).toBeNull();
    expect(parsePrKey("o/a#0")).toBeNull();
  });
});
