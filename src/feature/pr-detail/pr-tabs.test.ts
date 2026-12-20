import { describe, it, expect } from "vitest";
import {
  addTab,
  closeConfirmMessage,
  closeTab,
  closeTabs,
  loadTabKeys,
  moveTab,
  parseTabs,
  tabTooltip,
  tabToastText,
} from "./pr-tabs";

describe("moveTab", () => {
  it("右へドラッグするとドロップ先の位置に移る", () => {
    expect(moveTab([1, 2, 3, 4], 1, 3)).toEqual([2, 3, 1, 4]);
  });

  it("左へドラッグするとドロップ先の位置に移る", () => {
    expect(moveTab([1, 2, 3, 4], 4, 2)).toEqual([1, 4, 2, 3]);
  });

  it("存在しない PR 番号なら順番を変えない", () => {
    expect(moveTab([1, 2, 3], 9, 2)).toEqual([1, 2, 3]);
    expect(moveTab([1, 2, 3], 1, 9)).toEqual([1, 2, 3]);
  });

  it("同じ位置にドロップしたら順番を変えない", () => {
    expect(moveTab([1, 2, 3], 2, 2)).toEqual([1, 2, 3]);
  });
});

describe("tabTooltip", () => {
  it("タイトルとメモを改行して並べる", () => {
    expect(tabTooltip("Fix login", "後で再レビュー")).toBe("Fix login\nメモ: 後で再レビュー");
  });

  it("メモがなければタイトルだけ", () => {
    expect(tabTooltip("Fix login", undefined)).toBe("Fix login");
  });

  it("タイトル読み込み前ならメモだけ", () => {
    expect(tabTooltip(undefined, "後で再レビュー")).toBe("メモ: 後で再レビュー");
  });
});

describe("addTab", () => {
  it("開いた PR を末尾に追加する", () => {
    expect(addTab([2007], 2008)).toEqual([2007, 2008]);
  });

  it("既に開いている PR は重複させない", () => {
    expect(addTab([2007, 2008], 2007)).toEqual([2007, 2008]);
  });
});

describe("closeTab", () => {
  it("表示中のタブを閉じると右隣のタブに移る", () => {
    expect(closeTab([1, 2, 3], 2, 2)).toEqual({ tabs: [1, 3], active: 3 });
  });

  it("右隣がなければ左隣のタブに移る", () => {
    expect(closeTab([1, 2, 3], 3, 3)).toEqual({ tabs: [1, 2], active: 2 });
  });

  it("表示中でないタブを閉じても表示中のタブは変わらない", () => {
    expect(closeTab([1, 2, 3], 1, 3)).toEqual({ tabs: [2, 3], active: 3 });
  });

  it("最後のタブを閉じると表示中のタブはなくなる", () => {
    expect(closeTab([1], 1, 1)).toEqual({ tabs: [], active: null });
  });
});

describe("parseTabs", () => {
  it("保存された PR 番号の配列を読み込む", () => {
    expect(parseTabs("[2007,2008]")).toEqual([2007, 2008]);
  });

  it("壊れた値や番号以外の要素は無視する", () => {
    expect(parseTabs("not json")).toEqual([]);
    expect(parseTabs(null)).toEqual([]);
    expect(parseTabs('[1,"x",2.5,3]')).toEqual([1, 3]);
  });
});

describe("closeTabs", () => {
  it("指定した PR のタブをまとめて閉じ、表示中のタブは変えない", () => {
    expect(closeTabs([1, 2, 3, 4], [1, 3], 2)).toEqual({ tabs: [2, 4], active: 2 });
  });

  it("表示中のタブも閉じると、残ったタブのうち右隣に移る", () => {
    expect(closeTabs([1, 2, 3, 4], [2, 3], 2)).toEqual({ tabs: [1, 4], active: 4 });
  });

  it("全部閉じると表示中のタブはなくなる", () => {
    expect(closeTabs([1, 2], [1, 2], 1)).toEqual({ tabs: [], active: null });
  });

  it("開いていない PR 番号は無視する", () => {
    expect(closeTabs([1, 2], [9], 1)).toEqual({ tabs: [1, 2], active: 1 });
  });
});

describe("closeConfirmMessage", () => {
  it("閉じるタブの件数を入れた確認文を返す", () => {
    expect(closeConfirmMessage(3)).toBe("close・merge 済みの PR 3件のタブを閉じます");
  });
});

describe("tabToastText", () => {
  it("タイトルがあるときは PR 番号とタイトルを並べて出す", () => {
    expect(tabToastText(42, "ログイン画面を直す")).toBe("#42 ログイン画面を直す");
  });

  it("タイトルを読み込む前は PR 番号だけを出す", () => {
    expect(tabToastText(42, undefined)).toBe("#42");
  });
});

describe("loadTabKeys", () => {
  it("保存済みのタブは、PR の鍵として読む", () => {
    expect(loadTabKeys('["o/a#1","o/b#2"]', null, "o/a")).toEqual(["o/a#1", "o/b#2"]);
  });

  it("形の合わない鍵は捨てる", () => {
    expect(loadTabKeys('["o/a#1","x",3]', null, "o/a")).toEqual(["o/a#1"]);
  });

  it("新しいキーが無いときは、リポジトリ単位の古いタブを今のリポジトリの PR として読み替える", () => {
    expect(loadTabKeys(null, "[3,5]", "o/a")).toEqual(["o/a#3", "o/a#5"]);
  });

  it("どちらも無いときは空を返す", () => {
    expect(loadTabKeys(null, null, "o/a")).toEqual([]);
  });
});
