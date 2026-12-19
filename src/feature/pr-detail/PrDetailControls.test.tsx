import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PaneToggles } from "./PrDetailControls";

const pane = { left: true, right: true };
const noop = () => {};

describe("PaneToggles", () => {
  it("PC 表示では左右のペインを表すアイコンだけを出す", () => {
    const html = renderToStaticMarkup(<PaneToggles pane={pane} onChange={noop} variant="desktop" />);
    expect(html).toContain("lucide-panel-left");
    expect(html).toContain("lucide-panel-right");
    expect(html).not.toContain("lucide-folder-tree");
    expect(html).not.toContain("lucide-file-diff");
  });

  it("スマホ表示ではペインの中身を表すアイコンだけを出す", () => {
    const html = renderToStaticMarkup(<PaneToggles pane={pane} onChange={noop} variant="mobile" />);
    expect(html).toContain("lucide-folder-tree");
    expect(html).toContain("lucide-file-diff");
    expect(html).not.toContain("lucide-panel-left");
    expect(html).not.toContain("lucide-panel-right");
  });
});
