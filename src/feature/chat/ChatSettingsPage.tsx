import { useEffect } from "react";
import { applyStoredTheme } from "../../stored-theme";
import { ChatScreeningSettings } from "./ChatScreeningSettings";

export function ChatSettingsPage() {
  useEffect(() => {
    applyStoredTheme();
    document.title = "チャット設定 - ChillBox";
  }, []);

  return (
    <div className="overview settings-page">
      <h2 className="overview-title">チャット設定</h2>
      <ChatScreeningSettings />
      <a href="/">戻る</a>
    </div>
  );
}
