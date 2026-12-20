import { describe, it, expect } from "vitest";
import { fetchAllRepos, loadRepos, mergePrKeyLists, toggleRepo } from "./multi-repo";

describe("loadRepos", () => {
  it("保存済みの複数のリポジトリを読む", () => {
    expect(loadRepos('["o/a","o/b"]', null)).toEqual(["o/a", "o/b"]);
  });

  it("新しいキーが無いときは、古い1件を指定中のリポジトリの1件目として読み替える", () => {
    expect(loadRepos(null, "o/a")).toEqual(["o/a"]);
  });

  it("どちらも無いか空のときは空を返す", () => {
    expect(loadRepos(null, null)).toEqual([]);
    expect(loadRepos(null, " ")).toEqual([]);
  });

  it("文字列でない値と重複は捨てる", () => {
    expect(loadRepos('["o/a",1,"o/a",""]', null)).toEqual(["o/a"]);
  });
});

describe("fetchAllRepos", () => {
  it("すべてのリポジトリの結果を、指定した順にまとめる", async () => {
    const result = await fetchAllRepos(["o/a", "o/b"], async (repo) => [`${repo}:1`, `${repo}:2`]);
    expect(result).toEqual({ items: ["o/a:1", "o/a:2", "o/b:1", "o/b:2"], errors: [] });
  });

  it("1つのリポジトリの取得が失敗しても、他のリポジトリの結果は残し、失敗したリポジトリ名をエラーにする", async () => {
    const result = await fetchAllRepos(["o/a", "o/b"], async (repo) => {
      if (repo === "o/a") {
        throw new Error("not found");
      }
      return [`${repo}:1`];
    });
    expect(result).toEqual({ items: ["o/b:1"], errors: ["o/a: not found"] });
  });
});

describe("mergePrKeyLists", () => {
  it("新しいキーがあるときは、それを PR の鍵として読む", () => {
    expect(mergePrKeyLists('["o/a#1","o/b#1"]', [["o/a", [9]]])).toEqual(["o/a#1", "o/b#1"]);
  });

  it("新しいキーが無いときは、リポジトリごとの番号を鍵に読み替えてつなげる", () => {
    expect(
      mergePrKeyLists(null, [
        ["o/a", [3, 1]],
        ["o/b", [1]],
      ]),
    ).toEqual(["o/a#3", "o/a#1", "o/b#1"]);
  });
});

describe("toggleRepo", () => {
  it("選ばれていないリポジトリは末尾に足す", () => {
    expect(toggleRepo(["o/a"], "o/b")).toEqual(["o/a", "o/b"]);
  });

  it("選ばれているリポジトリは外す", () => {
    expect(toggleRepo(["o/a", "o/b"], "o/a")).toEqual(["o/b"]);
  });
});
