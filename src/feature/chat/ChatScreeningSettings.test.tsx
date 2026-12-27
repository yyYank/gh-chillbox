// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { SCREENING_WORDS_KEY } from "../../../server/chat/prompt-screening";
import { appStorage } from "../../app-storage";
import { ChatScreeningSettings } from "./ChatScreeningSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const container = document.createElement("div");
document.body.appendChild(container);
const root = createRoot(container);

afterEach(() => {
  act(() => root.render(null));
  appStorage.removeItem(SCREENING_WORDS_KEY);
});

const textarea = () => container.querySelector("textarea") as HTMLTextAreaElement;
const saveButton = () =>
  [...container.querySelectorAll("button")].find((b) => b.textContent === "保存") as HTMLButtonElement;

// React の onChange を発火させるため、value の setter を経由して input イベントを送る
function typeInto(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("ChatScreeningSettings", () => {
  it("保存済みの登録語を入力欄に表示する", () => {
    appStorage.setItem(SCREENING_WORDS_KEY, "青空商事\nProject Orion");
    act(() => root.render(<ChatScreeningSettings />));
    expect(textarea().value).toBe("青空商事\nProject Orion");
  });

  it("保存を押すまでは保存せず、押すと入力した登録語を保存する", () => {
    act(() => root.render(<ChatScreeningSettings />));
    act(() => typeInto(textarea(), "青空商事"));
    expect(appStorage.getItem(SCREENING_WORDS_KEY)).toBeNull();

    act(() => saveButton().click());
    expect(appStorage.getItem(SCREENING_WORDS_KEY)).toBe("青空商事");
  });
});
