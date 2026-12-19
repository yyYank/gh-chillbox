import { appStorage } from "./app-storage";

// App を経由しない単独ページでも、保存済みのテーマを反映する
export function applyStoredTheme() {
  const stored = appStorage.getItem("gh-chillbox:theme");
  const theme =
    stored === "light" || stored === "dark"
      ? stored
      : window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  document.documentElement.setAttribute("data-theme", theme);
}
