import { useState } from "react";
import { Send, Trash2, X } from "lucide-react";
import { renderMarkdown } from "../markdown/safe-html";
import type { ThreadMessage } from "./diff-threads";
import { useSession } from "../session-store/session-store";
import { useImageAttachments } from "../chat/use-image-attachments";
import { AttachedImageList } from "../chat/AttachedImageList";

type Props<A extends { key: string }> = {
  anchor: A;
  title: string;
  placeholder: string;
  // 質問の対象を表す、/api/chat に渡す項目
  target: Record<string, unknown>;
  messages: ThreadMessage[];
  repo: string;
  prNumber: number;
  prTitle: string;
  prBody: string;
  onAppend: (anchor: A, msg: ThreadMessage) => void;
  onDelete: (key: string) => void;
  onCancel: () => void;
};

export function DiffThreadView<A extends { key: string }>({
  anchor,
  title,
  placeholder,
  target,
  messages,
  repo,
  prNumber,
  prTitle,
  prBody,
  onAppend,
  onDelete,
  onCancel,
}: Props<A>) {
  const [input, setInput] = useState("");
  // 返事待ちの間に画面が破棄されても、戻ったときに待ち状態を出せるよう置き場所に持つ
  const [loading, setLoading] = useSession(`diff-thread:${repo}:${prNumber}:${anchor.key}:loading`, false);
  const { images, dragOver, dropHandlers, removeImage, clearImages } = useImageAttachments();
  const isNew = messages.length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const question = input.trim();
    if (!question) {
      return;
    }

    onAppend(anchor, { role: "user", content: question });
    setInput("");
    clearImages();
    setLoading(true);
    try {
      const payload: Record<string, unknown> = { repo, prNumber, question, prTitle, prBody, ...target };
      if (images.length > 0) {
        payload.imagePaths = images.map((img) => img.path);
      }
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(`API error: ${res.status}`);
      }
      const data = await res.json();
      onAppend(anchor, { role: "assistant", content: data.answer });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "エラーが発生しました";
      onAppend(anchor, { role: "assistant", content: `エラー: ${msg}` });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="diff-thread">
      <div className="diff-thread-header">
        <span className="diff-thread-range">{title}</span>
        {isNew ? (
          <button type="button" className="diff-thread-icon-btn" title="キャンセル" onClick={onCancel}>
            <X size={14} />
          </button>
        ) : (
          <button
            type="button"
            className="diff-thread-icon-btn"
            title="スレッドを削除"
            disabled={loading}
            onClick={() => onDelete(anchor.key)}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
      {messages.map((msg, i) => (
        <div key={i} className={`chat-message chat-message-${msg.role}`}>
          <div className="chat-message-label">{msg.role === "user" ? "You" : "Claude"}</div>
          {msg.role === "assistant" ? (
            <div
              className="chat-message-content markdown-body"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content) }}
            />
          ) : (
            <div className="chat-message-content">{msg.content}</div>
          )}
        </div>
      ))}
      {loading && (
        <div className="chat-message chat-message-assistant">
          <div className="chat-message-label">Claude</div>
          <div className="chat-message-content chat-loading">考え中…</div>
        </div>
      )}
      <AttachedImageList images={images} onRemove={removeImage} />
      <form
        className={`diff-thread-input-area${dragOver ? " chat-input-area-dragover" : ""}`}
        onSubmit={handleSubmit}
        {...dropHandlers}
      >
        <textarea
          className="chat-input"
          placeholder={isNew ? placeholder : "返信…"}
          value={input}
          autoFocus={isNew}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.metaKey) {
              e.preventDefault();
              handleSubmit(e);
            }
          }}
          disabled={loading}
          rows={2}
        />
        <button type="submit" className="chat-send-btn" disabled={loading || !input.trim()}>
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
