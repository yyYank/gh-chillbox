import { useEffect, useState } from "react";
import { appStorage } from "../../app-storage";
import { applyStoredTheme } from "../../stored-theme";
import { ChatScreeningSettings } from "../chat/ChatScreeningSettings";
import { DISABLED_TYPES_KEY, NOTIFICATION_CATEGORIES } from "./notification-settings";

function loadDisabledTypes(): Set<string> {
  try {
    const raw = appStorage.getItem(DISABLED_TYPES_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export function NotificationSettingsPage() {
  const [disabled, setDisabled] = useState<Set<string>>(loadDisabledTypes);
  const [openHelp, setOpenHelp] = useState<Set<string>>(new Set());

  const toggleHelp = (key: string) => {
    const next = new Set(openHelp);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    setOpenHelp(next);
  };

  useEffect(() => {
    applyStoredTheme();
    document.title = "設定 - ChillBox";
  }, []);

  const toggle = (key: string) => {
    const next = new Set(disabled);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    appStorage.setItem(DISABLED_TYPES_KEY, JSON.stringify([...next]));
    setDisabled(next);
  };

  return (
    <div className="overview">
      <h2 className="overview-title">設定</h2>
      <h3>通知</h3>
      <p>オフにした種類の通知は、通知欄に表示されず未読数にも数えません。</p>
      <ul className="notification-settings-list">
        {NOTIFICATION_CATEGORIES.map((c) => (
          <li key={c.key}>
            <label>
              <input type="checkbox" checked={!disabled.has(c.key)} onChange={() => toggle(c.key)} />
              {c.label}
            </label>
            <button
              type="button"
              className="notification-settings-help"
              aria-label={`${c.label}の説明`}
              aria-expanded={openHelp.has(c.key)}
              onClick={() => toggleHelp(c.key)}
            >
              ?
            </button>
            {openHelp.has(c.key) && <p className="notification-settings-description">{c.description}</p>}
          </li>
        ))}
      </ul>
      <ChatScreeningSettings />
      <a href="/">戻る</a>
    </div>
  );
}
