import { describe, it, expect } from "vitest";
import { pathStructure } from "./diff-path-structure";

describe("pathStructure", () => {
  it("直前のファイルがないとき、すべての階層が共通でない", () => {
    expect(pathStructure("internal/usecase/order/create.go", null)).toEqual({
      dirs: [
        { name: "internal", shared: false },
        { name: "usecase", shared: false },
        { name: "order", shared: false },
      ],
      fileName: "create.go",
      dirPath: "internal/usecase/order",
    });
  });

  it("同じディレクトリのファイルが続くとき、すべての階層が共通になる", () => {
    const s = pathStructure("internal/usecase/order/cancel.go", "internal/usecase/order/create.go");
    expect(s.dirs.map((d) => d.shared)).toEqual([true, true, true]);
    expect(s.fileName).toBe("cancel.go");
  });

  it("途中の階層から変わるとき、変わった階層から後ろが共通でない", () => {
    const s = pathStructure("internal/gateway/payment/client.go", "internal/usecase/order/cancel.go");
    expect(s.dirs).toEqual([
      { name: "internal", shared: true },
      { name: "gateway", shared: false },
      { name: "payment", shared: false },
    ]);
  });

  it("階層の名前が同じでも、手前の階層が違えば共通とみなさない", () => {
    const s = pathStructure("c/x/b.go", "a/x/b.go");
    expect(s.dirs.map((d) => d.shared)).toEqual([false, false]);
  });

  it("直前のファイルがより浅い階層にあるとき、深い階層は共通でない", () => {
    const s = pathStructure("a/b/c.go", "a/d.go");
    expect(s.dirs.map((d) => d.shared)).toEqual([true, false]);
  });

  it("リポジトリ直下のファイルは、階層が空で直上のディレクトリが null になる", () => {
    expect(pathStructure("README.md", "a/b.go")).toEqual({ dirs: [], fileName: "README.md", dirPath: null });
  });
});
