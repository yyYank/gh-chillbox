// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appStorage } from "../../../app-storage";
import { loadThreads } from "../../pr-diff/diff-thread-storage";
import { clearSessionStore } from "../../session-store/session-store";
import { ApiPreview } from "../api-preview/ApiPreview";
import { TestsPreview } from "../tests-preview/TestsPreview";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const container = document.createElement("div");
document.body.appendChild(container);
const root = createRoot(container);
const pr = { repo: "o/r", prNumber: 1, prTitle: "題名", prBody: "本文" };

const testFiles = [
  {
    path: "a.test.ts",
    framework: "jest",
    category: "unit",
    changed: true,
    cases: [{ kind: "test", names: ["x"], line: 3, dynamic: false, modifiers: [], change: "added" }],
  },
];
const specFiles = [
  {
    path: "api.yaml",
    changed: true,
    baseParseFailed: false,
    spec: {
      version: "3.x",
      endpoints: [
        {
          method: "GET",
          path: "/users",
          tags: [],
          deprecated: false,
          parameters: [],
          responses: [],
          change: "added",
          changedParts: [],
        },
      ],
    },
  },
];

const calls: { url: string; method?: string; body: Record<string, unknown> }[] = [];

beforeEach(() => {
  calls.length = 0;
  clearSessionStore();
  appStorage.setItem("gh-chillbox:insight-threads:o/r:1", "{}");
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.body) {
      calls.push({ url, method: init.method, body: JSON.parse(String(init.body)) });
    }
    const files = url.startsWith("/api/openapi") ? specFiles : testFiles;
    return Response.json(url === "/api/chat" ? { answer: "回答です" } : { files });
  });
});

afterEach(() => {
  act(() => root.render(null));
  vi.unstubAllGlobals();
});

const click = async (title: string) => {
  const button = container.querySelector<HTMLButtonElement>(`button[title="${title}"]`);
  await act(async () => button?.click());
};

const ask = async (question: string) => {
  const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(textarea, question);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => container.querySelector("form")?.requestSubmit());
};

describe("Insight の質問スレッド", () => {
  it("テストの行から質問すると、テストを対象にして送り、回答をその下に出す", async () => {
    await act(async () => root.render(<TestsPreview {...pr} />));
    await click("このテストについて質問");
    await ask("何を確認している？");

    const chat = calls.find((c) => c.url === "/api/chat");
    expect(chat?.body).toMatchObject({
      ...pr,
      question: "何を確認している？",
      insightTarget: { kind: "test", path: "a.test.ts", title: "x" },
    });
    expect(container.textContent).toContain("回答です");
  });

  it("endpoint の行から質問すると、endpoint を対象にして送り、詳細は開かない", async () => {
    await act(async () => root.render(<ApiPreview {...pr} />));
    await click("この endpoint について質問");
    await ask("影響は？");

    const chat = calls.find((c) => c.url === "/api/chat");
    expect(chat?.body.insightTarget).toMatchObject({ kind: "endpoint", path: "api.yaml", title: "GET /users" });
    expect(container.textContent).toContain("回答です");
    expect(container.querySelector(".api-endpoint-detail")).toBeNull();
  });

  it.each([
    ["表示中の全テストについて質問", undefined],
    ["このファイルの全テストについて質問", "a.test.ts"],
  ])("「%s」から、テストの一覧を対象にして送る", async (title, path) => {
    await act(async () => root.render(<TestsPreview {...pr} />));
    await click(title);
    await ask("テスト観点をすべて教えて");

    const target = calls.find((c) => c.url === "/api/chat")?.body.insightTarget as Record<string, unknown>;
    expect(target).toMatchObject({ kind: "tests", detail: expect.stringContaining("x（L3、added）") });
    expect(target.path).toBe(path);
    expect(container.textContent).toContain("回答です");
  });

  it.each([
    ["表示中の全 endpoint について質問", undefined],
    ["このファイルの全 endpoint について質問", "api.yaml"],
  ])("「%s」から、endpoint の一覧を対象にして送る", async (title, path) => {
    await act(async () => root.render(<ApiPreview {...pr} />));
    await click(title);
    await ask("影響をすべて教えて");

    const target = calls.find((c) => c.url === "/api/chat")?.body.insightTarget as Record<string, unknown>;
    expect(target).toMatchObject({ kind: "endpoints", detail: expect.stringContaining("GET /users") });
    expect(target.path).toBe(path);
  });

  it("差分でした全体への質問は、全部に切り替えると出ない", async () => {
    await act(async () => root.render(<TestsPreview {...pr} />));
    await click("表示中の全テストについて質問");
    await ask("差分の質問です");
    const all = [...container.querySelectorAll("button")].find((b) => b.textContent === "全部");
    await act(async () => all?.click());

    expect(container.textContent).not.toContain("差分の質問です");
    expect(container.querySelector('button[title="表示中の全テストについて質問"]')).not.toBeNull();
  });

  it("会話は diff と別に保存され、画面を読み直しても残る", async () => {
    await act(async () => root.render(<TestsPreview {...pr} />));
    await click("このテストについて質問");
    await ask("質問です");
    expect(loadThreads("o/r", 1)).toEqual({});

    await act(async () => root.render(null));
    clearSessionStore();
    await act(async () => root.render(<TestsPreview {...pr} />));
    expect(container.textContent).toContain("質問です");
    expect(container.textContent).toContain("回答です");
  });

  it("スレッドを削除すると表示と Claude のセッションが消え、入力欄も閉じる", async () => {
    await act(async () => root.render(<TestsPreview {...pr} />));
    await click("このテストについて質問");
    await ask("質問です");
    await click("スレッドを削除");

    expect(container.textContent).not.toContain("質問です");
    expect(container.querySelector("textarea")).toBeNull();
    const chat = calls.find((c) => c.url === "/api/chat");
    const deleted = calls.find((c) => c.method === "DELETE");
    expect(deleted?.body.threadKey).toEqual(expect.stringMatching(/^insight:test:/));
    expect(chat?.body.insightTarget).toMatchObject({ key: deleted?.body.threadKey });
  });
});
