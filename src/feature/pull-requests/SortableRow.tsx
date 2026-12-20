import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ChevronRight, EyeOff } from "lucide-react";
import { prKey, type PR } from "../../types";
import { MemoCell } from "./MemoCell";
import { AuthorAvatar } from "./AuthorAvatar";
import { prStateBadge } from "./pr-state";

type Props = {
  pr: PR;
  rank: number | null;
  reviewers: string;
  formatDate: (iso: string) => string;
  onContextMenu: (e: React.MouseEvent) => void;
  onDetail: (pr: PR) => void;
  onHide: (pr: PR) => void;
  memo: string;
  // リポジトリが複数あるときだけ、タイトルの前にリポジトリ名を出す
  showRepo?: boolean;
  onMemoChange: (text: string) => void;
};

export function SortableRow({
  pr,
  rank,
  reviewers,
  formatDate,
  onContextMenu,
  onDetail,
  onHide,
  memo,
  showRepo = false,
  onMemoChange,
}: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: prKey(pr) });

  // タッチは行全体の長押しで掴み、マウスはつまみだけで掴む
  const { onTouchStart, ...handleListeners } = listeners ?? {};

  const style = {
    // 行の高さが揃わないモバイル表示で縦に伸び縮みしないよう、移動だけを適用する
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
  };
  const stateBadge = prStateBadge(pr.state);

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className={`sortable-row${pr.isDraft ? " draft" : ""}`}
      onContextMenu={onContextMenu}
      onClick={() => onDetail(pr)}
      onTouchStart={onTouchStart as React.TouchEventHandler | undefined}
    >
      <td className="col-drag" {...attributes} {...handleListeners} onClick={(e) => e.stopPropagation()}>
        <span className="drag-handle">
          <GripVertical size={16} />
        </span>
      </td>
      <td className="col-rank">{rank ?? "—"}</td>
      <td className="col-number" onClick={(e) => e.stopPropagation()}>
        <a href={pr.url} target="_blank" rel="noopener noreferrer">
          #{pr.number}
        </a>
      </td>
      <td className="col-title">
        {showRepo && <span className="pr-repo-label">{pr.repo}</span>}
        {stateBadge && <span className={`draft-badge state-badge-${stateBadge.className}`}>{stateBadge.label}</span>}
        {pr.isDraft && <span className="draft-badge">Draft</span>}
        {pr.title}
      </td>
      <td className="col-author">
        <AuthorAvatar login={pr.author.login} />
        {pr.author.login}
      </td>
      <td>{reviewers}</td>
      <td className="col-date">{formatDate(pr.createdAt)}</td>
      <td className="col-date">{formatDate(pr.updatedAt)}</td>
      <MemoCell memo={memo} onChange={onMemoChange} />
      <td className="col-hide">
        <button
          type="button"
          className="detail-btn"
          onClick={(e) => {
            // 行の onClick で詳細が開かないようにする
            e.stopPropagation();
            onHide(pr);
          }}
          title="非表示"
        >
          <EyeOff size={16} />
        </button>
      </td>
      <td className="col-detail">
        <button
          type="button"
          className="detail-btn"
          onClick={(e) => {
            // 行の onClick と二重に別タブが開かないようにする
            e.stopPropagation();
            onDetail(pr);
          }}
          title="PR詳細"
        >
          <ChevronRight size={16} />
        </button>
      </td>
    </tr>
  );
}
