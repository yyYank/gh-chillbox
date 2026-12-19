import { describe, it, expect } from "vitest";
import { headerClickAction } from "./diff-header-click";

describe("headerClickAction", () => {
  it("スマホ幅(768px 以下)では、移動せずフルパスをトーストで出す", () => {
    expect(headerClickAction(390)).toBe("toast");
    expect(headerClickAction(768)).toBe("toast");
  });

  it("768px より広いときは、従来どおりファイル一覧へ移動する", () => {
    expect(headerClickAction(769)).toBe("reveal");
    expect(headerClickAction(1280)).toBe("reveal");
  });
});
