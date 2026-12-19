import { createPortal } from "react-dom";
import { ArrowLeft, FileDiff, FileText, FolderTree, PanelLeft, PanelRight } from "lucide-react";
import type { MobilePreview } from "./mobile-preview";
import { toggleLeft, toggleRight, type PaneVisibility } from "./pane-visibility";

type PaneTogglesProps = {
  pane: PaneVisibility;
  onChange: (next: PaneVisibility) => void;
};

// スマホでは左右のペインが上下に並ぶので、左右ではなく中身を表すアイコンにする
export function PaneToggles({ pane, onChange, variant }: PaneTogglesProps & { variant: "desktop" | "mobile" }) {
  const mobile = variant === "mobile";
  return (
    <div className="pane-toggles">
      <button
        type="button"
        className={`pane-toggle${pane.left ? " active" : ""}`}
        onClick={() => onChange(toggleLeft(pane))}
        aria-pressed={pane.left}
        title="変更ファイル・コメントの表示切替"
      >
        {mobile ? <FolderTree size={16} /> : <PanelLeft size={16} />}
      </button>
      <button
        type="button"
        className={`pane-toggle${pane.right ? " active" : ""}`}
        onClick={() => onChange(toggleRight(pane))}
        aria-pressed={pane.right}
        title="Chat / Diff / Insight の表示切替"
      >
        {mobile ? <FileDiff size={16} /> : <PanelRight size={16} />}
      </button>
    </div>
  );
}

type DesktopToolbarProps = PaneTogglesProps & {
  hidden: boolean;
  onBack: () => void;
};

// PC 表示: ペインの上に、一覧に戻るボタンとペイン切替を並べる
export function PrDetailDesktopToolbar({ pane, onChange, hidden, onBack }: DesktopToolbarProps) {
  return (
    <div className={`pane-toolbar${hidden ? " collapsed" : ""}`}>
      <button type="button" className="pr-detail-back" onClick={onBack}>
        <ArrowLeft size={16} />
        一覧に戻る
      </button>
      <PaneToggles pane={pane} onChange={onChange} variant="desktop" />
    </div>
  );
}

type MobileControlsProps = PaneTogglesProps & {
  headerPaneSlot: HTMLElement | null;
  drawerDetailSlot: HTMLElement | null;
  commentCount: number | null;
  onOpenPreview: (section: MobilePreview) => void;
};

// スマホ表示: ペイン切替はヘッダへ、スライド・本文・コメントを開くボタンはサイドドロワーへ出す
export function PrDetailMobileControls({
  pane,
  onChange,
  headerPaneSlot,
  drawerDetailSlot,
  commentCount,
  onOpenPreview,
}: MobileControlsProps) {
  return (
    <>
      {headerPaneSlot && createPortal(<PaneToggles pane={pane} onChange={onChange} variant="mobile" />, headerPaneSlot)}
      {commentCount !== null &&
        drawerDetailSlot &&
        createPortal(
          <>
            <h2 className="filter-drawer-title">
              <FileText size={16} />
              PR詳細
            </h2>
            <button type="button" className="filter-btn" onClick={() => onOpenPreview("slides")}>
              スライド
            </button>
            <button type="button" className="filter-btn" onClick={() => onOpenPreview("body")}>
              本文
            </button>
            <button type="button" className="filter-btn" onClick={() => onOpenPreview("comments")}>
              コメント ({commentCount})
            </button>
          </>,
          drawerDetailSlot,
        )}
    </>
  );
}
