// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppNotification } from "../../types";
import { NotificationDrawer } from "./NotificationDrawer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const container = document.createElement("div");
document.body.appendChild(container);
const root = createRoot(container);

afterEach(() => {
  act(() => root.render(null));
});

const notification: AppNotification = {
  id: "n1",
  type: "comment",
  prNumber: 12,
  prTitle: "ログイン画面を直す",
  message: "ここは **大事** な指摘です",
  actor: "alice",
  createdAt: "2026-12-19T00:00:00.000Z",
  url: "https://github.com/owner/repo/pull/12#issuecomment-99",
  prState: "open",
};

const renderDrawer = (onMarkRead: (id: string) => void) =>
  act(() =>
    root.render(
      <NotificationDrawer
        open
        onClose={() => {}}
        active={[notification]}
        dismissed={[]}
        readIds={new Set()}
        onDismiss={() => {}}
        onDismissClosed={() => {}}
        onMarkRead={onMarkRead}
      />,
    ),
  );

const previewButton = () =>
  container.querySelector<HTMLButtonElement>("button.notification-open-btn") as HTMLButtonElement;
const preview = () => container.querySelector(".notification-preview");

describe("NotificationDrawer のプレビュー", () => {
  it("通知を押すと、書式付きのコメント全文と GitHub で開くリンクが通知欄の中に出る", () => {
    renderDrawer(() => {});
    expect(preview()).toBeNull();

    act(() => previewButton().click());

    expect(preview()?.querySelector("strong")?.textContent).toBe("大事");
    const link = preview()?.querySelector<HTMLAnchorElement>("a.notification-preview-github");
    expect(link?.href).toBe(notification.url);
  });

  it("押した通知は既読になる", () => {
    const onMarkRead = vi.fn();
    renderDrawer(onMarkRead);

    act(() => previewButton().click());

    expect(onMarkRead).toHaveBeenCalledWith("n1");
  });

  it("もう一度押すとプレビューが閉じる", () => {
    renderDrawer(() => {});

    act(() => previewButton().click());
    act(() => previewButton().click());

    expect(preview()).toBeNull();
  });
});
