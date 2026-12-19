import { describe, it, expect } from "vitest";
import type { AppNotification } from "../../types";
import { categoryOf, filterVisibleNotifications } from "./notification-settings";

const notification = (id: string, type: string): AppNotification => ({
  id,
  type,
  prNumber: 1,
  prTitle: "title",
  message: "",
  actor: "",
  createdAt: "2026-12-19T00:00:00.000Z",
  url: "https://github.com/owner/repo/pull/1",
});

describe("categoryOf", () => {
  it("設定画面に並ぶ種類の reason はそのまま分類になる", () => {
    expect(categoryOf("mention")).toBe("mention");
    expect(categoryOf("assign")).toBe("assign");
  });

  it("設定画面に無い reason は「その他」に分類する", () => {
    expect(categoryOf("unknown_reason")).toBe("other");
  });
});

describe("filterVisibleNotifications", () => {
  it("オフにした種類が無ければ全件を表示する", () => {
    const list = [notification("1", "mention"), notification("2", "assign")];
    expect(filterVisibleNotifications(list, new Set())).toEqual(list);
  });

  it("オフにした種類の通知は表示しない", () => {
    const list = [notification("1", "mention"), notification("2", "assign")];
    expect(filterVisibleNotifications(list, new Set(["assign"])).map((n) => n.id)).toEqual(["1"]);
  });

  it("「その他」をオフにすると、設定画面に無い reason の通知も表示しない", () => {
    const list = [notification("1", "mention"), notification("2", "unknown_reason")];
    expect(filterVisibleNotifications(list, new Set(["other"])).map((n) => n.id)).toEqual(["1"]);
  });
});
