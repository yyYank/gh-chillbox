import { describe, it, expect } from "vitest";
import { appendActivity, isActivityKind, parseActivities } from "./review-activity";

describe("isActivityKind", () => {
  it("定義済みの操作種別だけを受け付ける", () => {
    for (const kind of ["pr-select", "pr-leave", "right-tab", "chat", "scroll", "focus", "blur"]) {
      expect(isActivityKind(kind)).toBe(true);
    }
    expect(isActivityKind("unknown")).toBe(false);
    expect(isActivityKind(1)).toBe(false);
  });
});

describe("parseActivities", () => {
  it("保存値が無い・壊れているときは空のログになる", () => {
    expect(parseActivities(undefined)).toEqual([]);
    expect(parseActivities("{broken")).toEqual([]);
    expect(parseActivities('{"a":1}')).toEqual([]);
  });
});

describe("appendActivity", () => {
  it("既存のログの末尾に操作を追記する", () => {
    const first = appendActivity(undefined, { at: "2026-11-30T00:00:00.000Z", kind: "pr-select" });
    const second = appendActivity(first, { at: "2026-11-30T00:01:00.000Z", kind: "chat" });
    expect(parseActivities(second)).toEqual([
      { at: "2026-11-30T00:00:00.000Z", kind: "pr-select" },
      { at: "2026-11-30T00:01:00.000Z", kind: "chat" },
    ]);
  });

  it("detail があれば一緒に残す", () => {
    const raw = appendActivity(undefined, { at: "2026-11-30T00:00:00.000Z", kind: "right-tab", detail: "diff" });
    expect(parseActivities(raw)).toEqual([{ at: "2026-11-30T00:00:00.000Z", kind: "right-tab", detail: "diff" }]);
  });
});
