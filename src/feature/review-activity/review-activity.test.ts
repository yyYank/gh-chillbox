import { describe, it, expect } from "vitest";
import {
  describeActivity,
  estimateReviewMs,
  formatDuration,
  shouldRecordScroll,
  type Activity,
} from "./review-activity";

const at = (min: number, sec = 0) => new Date(Date.UTC(2026, 10, 30, 0, min, sec)).toISOString();

describe("estimateReviewMs", () => {
  it("操作が1件以下なら0になる", () => {
    expect(estimateReviewMs([])).toBe(0);
    expect(estimateReviewMs([{ at: at(0), kind: "pr-select" }])).toBe(0);
  });

  it("5分以内の間隔はつながった時間として足す", () => {
    const log: Activity[] = [
      { at: at(0), kind: "pr-select" },
      { at: at(3), kind: "scroll" },
      { at: at(8), kind: "chat" },
    ];
    expect(estimateReviewMs(log)).toBe(8 * 60_000);
  });

  it("5分を超える間隔は足さない", () => {
    const log: Activity[] = [
      { at: at(0), kind: "pr-select" },
      { at: at(5, 1), kind: "scroll" },
      { at: at(6, 1), kind: "chat" },
    ];
    expect(estimateReviewMs(log)).toBe(60_000);
  });

  it("フォーカスが外れた・PRから離れたあとの間隔は足さない", () => {
    const log: Activity[] = [
      { at: at(0), kind: "pr-select" },
      { at: at(1), kind: "blur" },
      { at: at(2), kind: "focus" },
      { at: at(3), kind: "pr-leave" },
      { at: at(4), kind: "pr-select" },
    ];
    expect(estimateReviewMs(log)).toBe(2 * 60_000);
  });
});

describe("shouldRecordScroll", () => {
  it("前回のスクロール記録から30秒未満なら記録しない", () => {
    expect(shouldRecordScroll(null, 1_000)).toBe(true);
    expect(shouldRecordScroll(0, 29_999)).toBe(false);
    expect(shouldRecordScroll(0, 30_000)).toBe(true);
  });
});

describe("formatDuration", () => {
  it("時間・分・秒で表示する", () => {
    expect(formatDuration(0)).toBe("0秒");
    expect(formatDuration(65_000)).toBe("1分5秒");
    expect(formatDuration(3_725_000)).toBe("1時間2分5秒");
  });
});

describe("describeActivity", () => {
  const at0 = "2026-11-30T00:00:00.000Z";

  it("タブ操作はどのタブをクリックしたかを示す", () => {
    expect(describeActivity({ at: at0, kind: "right-tab", detail: "diff" })).toBe("Diffタブをクリックした");
    expect(describeActivity({ at: at0, kind: "right-tab", detail: "chat" })).toBe("Chatタブをクリックした");
    expect(describeActivity({ at: at0, kind: "right-tab", detail: "insight" })).toBe("Insightタブをクリックした");
  });

  it("タブ以外の操作は何をしたかを示す", () => {
    expect(describeActivity({ at: at0, kind: "pr-select" })).toBe("PRを開いた");
    expect(describeActivity({ at: at0, kind: "pr-leave" })).toBe("PRから離れた");
    expect(describeActivity({ at: at0, kind: "chat" })).toBe("チャットで質問した");
    expect(describeActivity({ at: at0, kind: "scroll" })).toBe("スクロールした");
    expect(describeActivity({ at: at0, kind: "focus" })).toBe("ウィンドウに戻った");
    expect(describeActivity({ at: at0, kind: "blur" })).toBe("ウィンドウから離れた");
  });
});
