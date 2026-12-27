import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Overview } from "./feature/overview/OverviewPage";
import { NotificationSettingsPage } from "./feature/notifications/NotificationSettingsPage";
import { ChatSettingsPage } from "./feature/chat/ChatSettingsPage";
import { initAppStorage } from "./app-storage";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("#root element not found");
}

initAppStorage().then(() => {
  const page =
    location.pathname === "/overview" ? (
      <Overview />
    ) : location.pathname === "/settings" ? (
      <NotificationSettingsPage />
    ) : location.pathname === "/chat-settings" ? (
      <ChatSettingsPage />
    ) : (
      <App />
    );
  createRoot(rootElement).render(<StrictMode>{page}</StrictMode>);
});
