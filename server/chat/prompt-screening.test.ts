import { describe, it, expect } from "vitest";
import { parseWords, removeWords } from "./prompt-screening";

describe("parseWords", () => {
  it("1行に1語として読み、空白だけの行は無視する", () => {
    expect(parseWords("青空商事\n\n  \nProject Orion\r\n")).toEqual(["青空商事", "Project Orion"]);
  });

  it("行頭や行末の空白も登録語の一部として残す", () => {
    expect(parseWords(" 青空 ")).toEqual([" 青空 "]);
  });

  it("未保存なら登録語なしとして扱う", () => {
    expect(parseWords(undefined)).toEqual([]);
  });
});

describe("removeWords", () => {
  it("登録語を文中から取り除く", () => {
    expect(removeWords("青空商事向けのクソったれの認証処理を直して", ["青空商事向けの", "クソったれの"])).toBe(
      "認証処理を直して",
    );
  });

  it("同じ位置で複数の登録語が一致するときは長いほうを取り除く", () => {
    expect(removeWords("青空商事向けの改修", ["青空商事", "青空商事向けの"])).toBe("改修");
  });

  it("正規表現の記号も文字どおりに扱う", () => {
    expect(removeWords("a.b と axb", ["a.b"])).toBe(" と axb");
  });

  it("空文字列の登録語は無視する", () => {
    expect(removeWords("そのまま", ["", "存在しない語"])).toBe("そのまま");
  });

  it("登録語がなければ入力をそのまま返す", () => {
    expect(removeWords("そのまま", [])).toBe("そのまま");
  });
});
