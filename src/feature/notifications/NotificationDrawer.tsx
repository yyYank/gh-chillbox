import { useState } from "react";
import { Eraser, CheckCircle, Trash2 } from "lucide-react";
import type { AppNotification } from "../../types";
import { renderGithubCommentHtml } from "../pr-detail/attachment-media";
import { formatDetail, formatHeadline, formatType } from "./notification-format";

type Props = {
  open: boolean;
  onClose: () => void;
  active: AppNotification[];
  dismissed: AppNotification[];
  readIds: Set<string>;
  onDismiss: (id: string) => void;
  onDismissClosed: () => void;
  onMarkRead: (id: string) => void;
  // リポジトリが複数あるときだけ、見出しにリポジトリ名を出す
  withRepo?: boolean;
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) {
    return "たった今";
  }
  if (diffMin < 60) {
    return `${diffMin}分前`;
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    return `${diffHour}時間前`;
  }
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}日前`;
}

function formatPrState(state: AppNotification["prState"]): string {
  switch (state) {
    case "merged":
      return "マージ済み";
    case "closed":
      return "クローズ済み";
    default:
      return "オープン";
  }
}

function NotificationPreview({ n }: { n: AppNotification }) {
  return (
    <div className="notification-preview">
      <div className="notification-preview-meta">
        <span className={`notification-preview-state state-${n.prState ?? "open"}`}>{formatPrState(n.prState)}</span>
        {n.actor && <span className="notification-preview-actor">@{n.actor}</span>}
      </div>
      {n.message ? (
        <div
          className="notification-preview-body markdown-body"
          dangerouslySetInnerHTML={{ __html: renderGithubCommentHtml(n.message) }}
        />
      ) : (
        <p className="notification-preview-body">{formatDetail(n)}</p>
      )}
      <a href={n.url} target="_blank" rel="noopener noreferrer" className="notification-preview-github">
        GitHubで開く
      </a>
    </div>
  );
}

export function NotificationDrawer({
  open,
  onClose,
  active,
  dismissed,
  readIds,
  onDismiss,
  onDismissClosed,
  onMarkRead,
  withRepo = false,
}: Props) {
  const [tab, setTab] = useState<"active" | "dismissed">("active");
  const [openId, setOpenId] = useState<string | null>(null);

  // 通知を押すと通知欄の中でプレビューを開く。開いた通知は読んだものとして扱う
  const togglePreview = (n: AppNotification) => {
    if (openId === n.id) {
      setOpenId(null);
      return;
    }
    setOpenId(n.id);
    if (!readIds.has(n.id)) {
      onMarkRead(n.id);
    }
  };

  const items = tab === "active" ? active : dismissed;
  const closedCount = active.filter((n) => n.prState === "closed" || n.prState === "merged").length;

  return (
    <>
      {open && <div className="drawer-overlay" onClick={onClose} role="presentation" />}
      <aside className={`drawer ${open ? "drawer-open" : ""}`}>
        <div className="drawer-header">
          <h2>通知</h2>
          <button type="button" className="drawer-close-btn" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="drawer-tabs">
          <button
            type="button"
            className={`drawer-tab ${tab === "active" ? "active" : ""}`}
            onClick={() => setTab("active")}
          >
            通知 ({active.length})
          </button>
          <button
            type="button"
            className={`drawer-tab ${tab === "dismissed" ? "active" : ""}`}
            onClick={() => setTab("dismissed")}
          >
            削除済み ({dismissed.length})
          </button>
        </div>

        {tab === "active" && closedCount > 0 && (
          <div className="drawer-bulk-actions">
            <button type="button" className="dismiss-closed-btn" onClick={onDismissClosed}>
              <Trash2 size={14} />
              クローズ済PRの通知をまとめて消す ({closedCount})
            </button>
          </div>
        )}

        <div className="drawer-body">
          {items.length === 0 && (
            <div className="drawer-empty">
              {tab === "dismissed" ? "削除済みの通知はありません" : "通知はありません"}
            </div>
          )}
          {items.map((n) => {
            const isRead = readIds.has(n.id);
            const isOpen = openId === n.id;
            return (
              <div key={n.id} className={`notification-item ${!isRead && tab === "active" ? "unread" : ""}`}>
                <div className="notification-content">
                  <span className="notification-type-badge">{formatType(n.type)}</span>
                  <p className="notification-message">
                    <button
                      type="button"
                      className="notification-open-btn notification-link"
                      aria-expanded={isOpen}
                      onClick={() => togglePreview(n)}
                    >
                      {formatHeadline(n, withRepo)}
                    </button>
                  </p>
                  {!isOpen && formatDetail(n) && <p className="notification-detail">{formatDetail(n)}</p>}
                  {isOpen && <NotificationPreview n={n} />}
                  <span className="notification-time">{formatTime(n.createdAt)}</span>
                </div>
                {tab === "active" && (
                  <div className="notification-actions">
                    {!isRead && (
                      <button
                        type="button"
                        className="mark-read-btn"
                        onClick={() => onMarkRead(n.id)}
                        title="既読にする"
                      >
                        <CheckCircle size={16} />
                      </button>
                    )}
                    <button type="button" className="dismiss-btn" onClick={() => onDismiss(n.id)} title="通知を削除">
                      <Eraser size={16} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>
    </>
  );
}
