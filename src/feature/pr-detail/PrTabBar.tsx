import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ListX, MessagesSquare, Send, X } from "lucide-react";
import { closeConfirmMessage, tabToastText, tabTooltip } from "./pr-tabs";
import { parsePrKey } from "../../types";
import { useIsMobile } from "./viewport";
import { Tooltip } from "./Tooltip";
import { BroadcastPresets } from "../chat/BroadcastPresets";

// diff のファイル見出しのトーストと同じ長さだけ出す
const TAB_TOAST_MS = 2500;

// タブは PR の鍵(owner/repo#番号)で扱う
type Props = {
  tabs: string[];
  active: string | null;
  titles: Record<string, string>;
  memos: Record<string, string>;
  onSelect: (tabKey: string) => void;
  onClose: (tabKey: string) => void;
  onReorder: (from: string, to: string) => void;
  onBroadcast: (
    question: string,
    options: { skipWithHistory: boolean; skipApproved: boolean },
  ) => Promise<{ sent: string[]; skipped: string[] }>;
  onFindClosed: () => Promise<string[]>;
  onCloseTabs: (tabKeys: string[]) => void;
  // リポジトリが複数あるときだけ、タブの見出しにリポジトリ名を添える
  showRepo?: boolean;
};

function tabNumber(tabKey: string): number {
  return parsePrKey(tabKey)?.number ?? 0;
}

function tabRepo(tabKey: string): string {
  return parsePrKey(tabKey)?.repo ?? "";
}

// 押したときに gh で状態を確かめ、確認してから close / merge 済みの PR のタブをまとめて閉じる
function CloseClosedTabs({
  titles,
  showRepo,
  onFindClosed,
  onCloseTabs,
}: {
  titles: Props["titles"];
  showRepo: boolean;
  onFindClosed: Props["onFindClosed"];
  onCloseTabs: Props["onCloseTabs"];
}) {
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState<string[] | null>(null);

  const run = async () => {
    setChecking(true);
    setStatus(null);
    try {
      const closed = await onFindClosed();
      if (closed.length === 0) {
        setStatus("閉じるタブはありません");
      } else {
        setPending(closed);
      }
    } catch (err) {
      setStatus(`確認できませんでした: ${err instanceof Error ? err.message : "エラー"}`);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="pr-tab-broadcast">
      {(checking || status) && <span className="pr-tab-broadcast-status">{checking ? "確認中…" : status}</span>}
      <button
        type="button"
        className="pr-tab-broadcast-toggle"
        onClick={run}
        disabled={checking}
        title="close / merge 済みの PR のタブを閉じる"
      >
        <ListX size={14} />
      </button>
      {pending && (
        <div className="chat-preview-overlay" onClick={() => setPending(null)}>
          <div
            className="chat-preview-modal pr-broadcast-modal"
            role="dialog"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setPending(null);
              }
            }}
          >
            <div className="chat-preview-header">
              <span>{closeConfirmMessage(pending.length)}</span>
              <button type="button" className="chat-preview-close" onClick={() => setPending(null)}>
                <X size={16} />
              </button>
            </div>
            <ul className="pr-close-confirm-list">
              {pending.map((k) => (
                <li key={k}>
                  {showRepo && `${tabRepo(k)} `}#{tabNumber(k)} {titles[k] ?? ""}
                </li>
              ))}
            </ul>
            <div className="pr-broadcast-footer">
              <button type="button" className="pr-close-confirm-cancel" onClick={() => setPending(null)}>
                キャンセル
              </button>
              <button
                type="button"
                className="pr-broadcast-send"
                autoFocus
                onClick={() => {
                  onCloseTabs(pending);
                  setStatus(`閉じた ${pending.length}件`);
                  setPending(null);
                }}
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 開いている全タブの Chat に同じ質問を送る。会話があるタブを飛ばすかは選べる
function BroadcastAsk({ onBroadcast }: { onBroadcast: Props["onBroadcast"] }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [skipWithHistory, setSkipWithHistory] = useState(false);
  const [skipApproved, setSkipApproved] = useState(false);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const submit = async () => {
    const question = input.trim();
    if (!question) {
      return;
    }
    // 返事を待つ間も操作できるよう、送ったらすぐ閉じて結果はボタンの横に出す
    setOpen(false);
    setInput("");
    setSending(true);
    setStatus(null);
    try {
      const { sent, skipped } = await onBroadcast(question, { skipWithHistory, skipApproved });
      setStatus(`送信 ${sent.length}件 / スキップ ${skipped.length}件`);
    } catch (err) {
      // approve 状態を取得できなかったときは、どのタブにも送らずに止める
      setStatus(`送信できませんでした: ${err instanceof Error ? err.message : "エラー"}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="pr-tab-broadcast">
      {(sending || status) && <span className="pr-tab-broadcast-status">{sending ? "送信中…" : status}</span>}
      <button
        type="button"
        className="pr-tab-broadcast-toggle"
        onClick={() => setOpen(true)}
        title="全タブの Chat に同じ質問を送る"
      >
        <MessagesSquare size={14} />
      </button>
      {open && (
        <div className="chat-preview-overlay" onClick={() => setOpen(false)}>
          <form
            className="chat-preview-modal pr-broadcast-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setOpen(false);
              }
            }}
          >
            <div className="chat-preview-header">
              <span>全タブに質問</span>
              <button type="button" className="chat-preview-close" onClick={() => setOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="pr-broadcast-body">
              <BroadcastPresets input={input} onPick={setInput} />
              <textarea
                autoFocus
                rows={4}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    submit();
                  }
                }}
                placeholder="例: このPRを要約して"
              />
              <label className="pr-broadcast-skip">
                <input
                  type="checkbox"
                  checked={skipWithHistory}
                  onChange={(e) => setSkipWithHistory(e.target.checked)}
                />
                チャット履歴があるタブはスキップ
              </label>
              <label className="pr-broadcast-skip">
                <input type="checkbox" checked={skipApproved} onChange={(e) => setSkipApproved(e.target.checked)} />
                approve済みのタブはスキップ
              </label>
            </div>
            <div className="pr-broadcast-footer">
              <button type="submit" className="pr-broadcast-send" disabled={!input.trim()}>
                <Send size={14} />
                送信
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function SortableTab({
  tabKey,
  active,
  title,
  memo,
  showRepo,
  dragging,
  onSelect,
  onClose,
}: {
  tabKey: string;
  active: boolean;
  title?: string;
  memo?: string;
  showRepo: boolean;
  dragging: boolean;
  onSelect: (tabKey: string) => void;
  onClose: (tabKey: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tabKey });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`pr-tab${active ? " active" : ""}`}
      {...attributes}
      {...listeners}
      role="presentation"
    >
      <Tooltip className="pr-tab-inner" content={tabTooltip(title, memo)} disabled={dragging}>
        <button
          type="button"
          className="pr-tab-label"
          role="tab"
          aria-selected={active}
          onClick={() => onSelect(tabKey)}
        >
          {showRepo && <span className="pr-tab-repo">{tabRepo(tabKey)}</span>}
          <span className="pr-tab-number">#{tabNumber(tabKey)}</span>
          {title && <span className="pr-tab-title">{title}</span>}
        </button>
        <button type="button" className="pr-tab-close" onClick={() => onClose(tabKey)} title="タブを閉じる">
          <X size={12} />
        </button>
      </Tooltip>
    </div>
  );
}

export function PrTabBar({
  tabs,
  active,
  titles,
  memos,
  onSelect,
  onClose,
  onReorder,
  onBroadcast,
  onFindClosed,
  onCloseTabs,
  showRepo = false,
}: Props) {
  // 5px 以上動かしたときだけドラッグにして、クリックでのタブ切り替えを妨げない
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [dragging, setDragging] = useState(false);
  const isMobile = useIsMobile();
  // 続けて押したときも表示時間を数え直せるよう、押すたびに id を変える
  const [tabToast, setTabToast] = useState<{ text: string; id: number } | null>(null);

  useEffect(() => {
    if (!tabToast) {
      return;
    }
    const timer = setTimeout(() => setTabToast(null), TAB_TOAST_MS);
    return () => clearTimeout(timer);
  }, [tabToast]);

  const handleSelect = (tabKey: string) => {
    onSelect(tabKey);
    if (isMobile) {
      setTabToast((prev) => ({ text: tabToastText(tabNumber(tabKey), titles[tabKey]), id: (prev?.id ?? 0) + 1 }));
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDragging(false);
    const { active: dragActive, over } = event;
    if (over && dragActive.id !== over.id) {
      onReorder(String(dragActive.id), String(over.id));
    }
  };

  return (
    <div className="pr-tab-row">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={() => setDragging(true)}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDragging(false)}
      >
        <SortableContext items={tabs} strategy={horizontalListSortingStrategy}>
          <div className="pr-tab-bar" role="tablist">
            {tabs.map((k) => (
              <SortableTab
                key={k}
                tabKey={k}
                active={k === active}
                title={titles[k]}
                memo={memos[k]}
                showRepo={showRepo}
                dragging={dragging}
                onSelect={handleSelect}
                onClose={onClose}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <CloseClosedTabs titles={titles} showRepo={showRepo} onFindClosed={onFindClosed} onCloseTabs={onCloseTabs} />
      <BroadcastAsk onBroadcast={onBroadcast} />
      {tabToast &&
        createPortal(
          <div key={tabToast.id} className="diff-path-toast" role="status">
            {tabToast.text}
          </div>,
          document.body,
        )}
    </div>
  );
}
