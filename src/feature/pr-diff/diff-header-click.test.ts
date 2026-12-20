import { describe, it, expect } from "vitest";
import { headerClickAction, togglePathToast } from "./diff-header-click";

describe("headerClickAction", () => {
  it("スマホ幅(768px 以下)では、移動せずフルパスをトーストで出す", () => {
    expect(headerClickAction(390)).toBe("toast");
    expect(headerClickAction(768)).toBe("toast");
  });

  it("768px より広いときは、チャットへ移動か階層を見るかを選ぶメニューを出す", () => {
    expect(headerClickAction(769)).toBe("menu");
    expect(headerClickAction(1280)).toBe("menu");
  });
});

describe("togglePathToast", () => {
  it("出ていないときに見出しを押すと、そのファイルのトーストを出す", () => {
    expect(togglePathToast(null, "a/b.go")).toEqual({ path: "a/b.go", id: 1 });
  });

  it("同じファイルの見出しをもう一度押すと消す", () => {
    expect(togglePathToast({ path: "a/b.go", id: 1 }, "a/b.go")).toBeNull();
  });

  it("別のファイルの見出しを押すと、そのファイルの表示に切り替える", () => {
    expect(togglePathToast({ path: "a/b.go", id: 1 }, "c/d.go")).toEqual({ path: "c/d.go", id: 2 });
  });
});
