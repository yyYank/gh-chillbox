// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { NotificationSettingsPage } from "./NotificationSettingsPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// テーマの適用で使うが jsdom には無いので、常に「ライトモード」を返す代わりを置く
window.matchMedia = ((query: string) =>
  ({ matches: false, media: query }) as MediaQueryList) as typeof window.matchMedia;

const container = document.createElement("div");
document.body.appendChild(container);
const root = createRoot(container);

afterEach(() => {
  act(() => root.render(<></>));
});

const authorHelpButton = () =>
  container.querySelector<HTMLButtonElement>('button[aria-label="作成者通知の説明"]') as HTMLButtonElement;

describe("NotificationSettingsPage", () => {
  it("?を押すと説明が出て、もう一度押すと消える", () => {
    act(() => root.render(<NotificationSettingsPage />));
    const description = "自分が作ったIssueやPRに、コメントなどの動きがあったとき";
    expect(container.textContent).not.toContain(description);

    act(() => authorHelpButton().click());
    expect(container.textContent).toContain(description);

    act(() => authorHelpButton().click());
    expect(container.textContent).not.toContain(description);
  });
});
