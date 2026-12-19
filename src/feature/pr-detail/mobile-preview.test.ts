import { describe, it, expect } from "vitest";
import { isSectionContentShown } from "./mobile-preview";

describe("isSectionContentShown", () => {
  it("アコーディオンが開いていれば中身を出す", () => {
    expect(isSectionContentShown(true, null, "body")).toBe(true);
  });

  it("アコーディオンが閉じていても、スマホでその項目を全画面表示しているときは中身を出す", () => {
    expect(isSectionContentShown(false, "body", "body")).toBe(true);
  });

  it("アコーディオンが閉じていて、別の項目を全画面表示しているときは中身を出さない", () => {
    expect(isSectionContentShown(false, "comments", "body")).toBe(false);
    expect(isSectionContentShown(false, null, "body")).toBe(false);
  });
});
