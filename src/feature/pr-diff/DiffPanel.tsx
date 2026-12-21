import { Fragment, useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  FolderOpen,
  FileText,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  MessageSquarePlus,
  Type,
  BookOpen,
} from "lucide-react";
import { filterDiffFiles, type DiffFileEntry } from "./diff-filters";
import { parseDiff, type DiffFile, type DiffLine } from "./diff-parse";
import { expandGap, gapsOf, lineCount, type ExpandDirection, type Gap } from "./diff-expand";
import { fetchPrFileContent } from "./pr-file-content";
import { foldRegions, visibleRows, type FoldRegion } from "./diff-indent-fold";
import { hunkPositions, parseHunkHeader } from "./diff-hunk-header";

type HunkPosition = { index: number; total: number };
import { buildThreadAnchor, formatLineRange, lineLabel, type ThreadAnchor, type ThreadMessage } from "./diff-threads";
import { loadThreads, appendThreadMessage, removeThread, type ThreadMap } from "./diff-thread-storage";
import { DiffThreadView } from "./DiffThreadView";
import { initSession, loadSessionOnce, useSession, type LoadState } from "../session-store/session-store";
import { countViewed, resolveCollapsed, type FoldRecords } from "./diff-viewed";
import type { PrViewed } from "./usePrViewed";
import { languageFromPath, highlightLine } from "./diff-highlight";
import { stepFontSize, parseFontSize } from "./diff-font-size";
import { isMarkdown } from "./diff-markdown";
import { headerClickAction, togglePathToast, type PathToast } from "./diff-header-click";
import { dirColorIndex, pathStructure } from "./diff-path-structure";
import { treeContextRows, type TreeContextRow } from "./diff-tree-context";
import { MarkdownPreview } from "./MarkdownPreview";
import { docItemsByHunk, isDocPeekTarget } from "./diff-doc-peek";
import type { GoDocItem, GoPackage } from "../insights/godoc-preview/godoc-preview";
import { ItemView } from "../insights/godoc-preview/GoDocPreview";
import { MarpPreview } from "./MarpPreview";
import { clickLine, isLineSelected, selectionRange, type LineSelection } from "./diff-line-selection";
import { appStorage } from "../../app-storage";

const FONT_SIZE_STORAGE_KEY = "gh-chillbox:diff-font-size";
// トーストのツリーで、1つの階層に出す隣の差分の件数
const TREE_TOAST_LIMIT = 5;
// App.css の --dir-color-0〜5 と同じ数
const DIR_PALETTE_SIZE = 6;
// hunk の間を一度に広げる行数
const EXPAND_STEP = 20;
// たたみこみの操作を出す最小の行数と、タブを数える幅
const FOLD_MIN_LINES = 3;
const FOLD_TAB_WIDTH = 4;
const EMPTY_FOLDS: ReadonlySet<number> = new Set();
const EMPTY_GODOC: LoadState<GoPackage[]> = { loading: false, error: null, data: null };
const EMPTY_DOC_BY_HUNK: ReadonlyMap<number, GoDocItem[]> = new Map();

// 広げるために取得したファイル全文。PR 詳細を開いている間だけ持つ
type FileContentState = { loading: boolean; error: string | null; content: string | null };

type Props = {
  repo: string;
  prNumber: number;
  prTitle?: string;
  prBody?: string;
  onFileHeaderClick?: (path: string) => void;
  // モバイルで絞り込み欄を出すサイドドロワー内の置き場所
  drawerSlot?: HTMLElement | null;
  // GitHub の viewed の状態。左のファイル一覧と共有するため PR 詳細が持つ
  viewed: PrViewed;
};

function loadFoldRecords(repo: string, prNumber: number): FoldRecords {
  try {
    const raw = appStorage.getItem(`gh-chillbox:${repo}:${prNumber}:diff-fold`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveFoldRecords(repo: string, prNumber: number, records: FoldRecords) {
  try {
    appStorage.setItem(`gh-chillbox:${repo}:${prNumber}:diff-fold`, JSON.stringify(records));
  } catch {}
}

const MD_MODES = ["raw", "preview", "slide"] as const;
type MdMode = (typeof MD_MODES)[number];

export function DiffPanel({
  repo,
  prNumber,
  prTitle = "",
  prBody = "",
  onFileHeaderClick,
  drawerSlot = null,
  viewed,
}: Props) {
  const [diff, setDiff] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pathQuery, setPathQuery] = useState("");
  const [textQuery, setTextQuery] = useState("");
  const [foldRecords, setFoldRecords] = useState<FoldRecords>(() => loadFoldRecords(repo, prNumber));
  // Diff タブを離れている間に届いた回答も、戻ったときにすぐ表示できるよう置き場所に持つ
  const threadsKey = `diff-threads:${repo}:${prNumber}`;
  initSession(threadsKey, () => loadThreads(repo, prNumber));
  const [threads, setThreads] = useSession<ThreadMap>(threadsKey, {});
  const [pending, setPending] = useState<ThreadAnchor | null>(null);
  const [lineSelection, setLineSelection] = useState<LineSelection | null>(null);
  const { pullRequestId, viewedStates, setViewed } = viewed;
  // viewed の状態が取れるまでは、自分の開け閉めの記録だけで決める
  const collapsedFiles = useMemo(
    () => resolveCollapsed(foldRecords, pullRequestId ? viewedStates : null),
    [foldRecords, pullRequestId, viewedStates],
  );
  const [mdModes, setMdModes] = useState<Map<string, MdMode>>(new Map());
  const [pathToast, setPathToast] = useState<PathToast | null>(null);
  // PC 幅で見出しを押したときに、二択のメニューを出しているファイル
  const [headerMenu, setHeaderMenu] = useState<string | null>(null);
  // hunk の行から開いた、宣言のドキュメント。同じ hunk をもう一度押すと閉じる
  const [docPeek, setDocPeek] = useState<{ key: string; items: GoDocItem[] } | null>(null);
  // ファイルごとの、hunk の間を広げたあとの行の並び
  const [expandedLines, setExpandedLines] = useState<Map<string, DiffLine[]>>(new Map());
  const [fileContents, setFileContents] = useState<Map<string, FileContentState>>(new Map());
  // ファイルごとの、たたみこんでいるブロックの始まりの行の位置。PR 詳細を開いている間だけ持つ
  const [indentFolds, setIndentFolds] = useState<Map<string, ReadonlySet<number>>>(new Map());
  const [fontSize, setFontSize] = useState(() => {
    try {
      return parseFontSize(appStorage.getItem(FONT_SIZE_STORAGE_KEY));
    } catch {
      return parseFontSize(null);
    }
  });

  const changeFontSize = (delta: 1 | -1) => {
    const next = stepFontSize(fontSize, delta);
    setFontSize(next);
    try {
      appStorage.setItem(FONT_SIZE_STORAGE_KEY, String(next));
    } catch {}
  };

  useEffect(() => {
    setPending(null);
    setLineSelection(null);
    setExpandedLines(new Map());
    setFileContents(new Map());
    setIndentFolds(new Map());
  }, [repo, prNumber]);

  // 中身が増えて時間では読み切れないので、diff をスクロールしたら消す
  const toastOpen = pathToast !== null || docPeek !== null || headerMenu !== null;
  useEffect(() => {
    if (!toastOpen) {
      return;
    }
    // 行が多くてトーストの中をスクロールしたときは消さない
    const close = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(".diff-tree-toast")) {
        return;
      }
      setPathToast(null);
      setDocPeek(null);
      setHeaderMenu(null);
    };
    window.addEventListener("scroll", close, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", close, { capture: true });
  }, [toastOpen]);

  // メニューの外を押したら消す。見出しを押したときは見出しの側で切り替える
  useEffect(() => {
    if (headerMenu === null) {
      return;
    }
    const close = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest(".diff-header-menu, .diff-file-header")) {
        return;
      }
      setHeaderMenu(null);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [headerMenu]);

  // ドキュメントは hunk の行に操作を出すかどうかを決めるのに要るので、Diff タブを開いたときに取得する。
  // Insight の godoc サブタブと同じ置き場所を使い、取得済みなら使い回す
  const godocKey = `insight:godoc:${repo}:${prNumber}:changed`;
  const [godoc] = useSession<LoadState<GoPackage[]>>(godocKey, EMPTY_GODOC);
  const hasGoTarget = useMemo(() => diff !== null && parseDiff(diff).some((f) => isDocPeekTarget(f.path)), [diff]);
  useEffect(() => {
    if (!hasGoTarget) {
      return;
    }
    const params = new URLSearchParams({ repo, number: String(prNumber), scope: "changed" });
    loadSessionOnce<GoPackage[]>(godocKey, () =>
      fetch(`/api/godoc?${params}`)
        .then((res) => {
          if (!res.ok) {
            throw new Error(`API error: ${res.status}`);
          }
          return res.json();
        })
        .then((d) => {
          if (d.error) {
            throw new Error(d.error);
          }
          return d.packages ?? [];
        }),
    );
  }, [hasGoTarget, godocKey, repo, prNumber]);

  const handleFileHeaderClick = (path: string) => {
    if (headerClickAction(window.innerWidth) === "toast") {
      setDocPeek(null);
      setPathToast((prev) => togglePathToast(prev, path));
      return;
    }
    setHeaderMenu((prev) => (prev === path ? null : path));
  };

  const handleAppend = useCallback(
    (anchor: ThreadAnchor, msg: ThreadMessage) => {
      setThreads(appendThreadMessage(repo, prNumber, anchor, msg));
      setPending((p) => (p?.key === anchor.key ? null : p));
    },
    [repo, prNumber],
  );

  const handleDelete = useCallback(
    (key: string) => {
      setThreads(removeThread(repo, prNumber, key));
      fetch("/api/chat/session", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo, prNumber, threadKey: key }),
      }).catch(() => {});
    },
    [repo, prNumber],
  );

  const setCollapsed = useCallback(
    (path: string, collapsed: boolean, viewed: boolean) => {
      setFoldRecords((prev) => {
        const next = { ...prev, [path]: { collapsed, viewed } };
        saveFoldRecords(repo, prNumber, next);
        return next;
      });
    },
    [repo, prNumber],
  );

  const toggleCollapse = useCallback(
    (path: string) => setCollapsed(path, !collapsedFiles.has(path), viewedStates[path] === "VIEWED"),
    [setCollapsed, collapsedFiles, viewedStates],
  );

  const setMdMode = (path: string, mode: MdMode) => {
    setMdModes((prev) => new Map(prev).set(path, mode));
  };
  const mdModeOf = (path: string): MdMode => mdModes.get(path) ?? "raw";

  // GitHub の Files changed と同じく、viewed にしたら畳み、外したら開く
  const toggleViewed = useCallback(
    (path: string, nextViewed: boolean) => {
      if (!pullRequestId) {
        return;
      }
      const prevState = viewedStates[path];
      setCollapsed(path, nextViewed, nextViewed);
      setViewed(path, nextViewed).then((ok) => {
        if (!ok) {
          setCollapsed(path, !nextViewed, prevState === "VIEWED");
        }
      });
    },
    [pullRequestId, viewedStates, setViewed, setCollapsed],
  );

  useEffect(() => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ repo, number: String(prNumber) });
    fetch(`/api/pr-diff?${params}`)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`API error: ${res.status}`);
        }
        return res.json();
      })
      .then((data) => setDiff(data.diff))
      .catch((e) => setError(e instanceof Error ? e.message : "取得に失敗しました"))
      .finally(() => setLoading(false));
  }, [repo, prNumber]);

  const allFiles = useMemo(() => (diff ? parseDiff(diff) : []), [diff]);

  const filterEntries: DiffFileEntry[] = useMemo(
    () => allFiles.map((f) => ({ path: f.path, rawContent: f.rawContent })),
    [allFiles],
  );

  const filteredPaths = useMemo(() => {
    const result = filterDiffFiles(filterEntries, pathQuery, textQuery);
    return new Set(result.map((f) => f.path));
  }, [filterEntries, pathQuery, textQuery]);

  const filteredFiles = useMemo(() => allFiles.filter((f) => filteredPaths.has(f.path)), [allFiles, filteredPaths]);

  // 広げたファイルは、広げたあとの行の並びを使う
  const linesOf = useCallback((file: DiffFile) => expandedLines.get(file.path) ?? file.lines, [expandedLines]);

  const highlightedLines = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const f of allFiles) {
      const language = languageFromPath(f.path);
      map.set(
        f.path,
        linesOf(f).map((l) => (l.type === "hunk" ? "" : highlightLine(l.content || " ", language))),
      );
    }
    return map;
  }, [allFiles, linesOf]);

  const applyExpand = (file: DiffFile, gap: Gap, content: string, direction: ExpandDirection) => {
    setExpandedLines((prev) =>
      new Map(prev).set(file.path, expandGap(prev.get(file.path) ?? file.lines, gap, content, direction, EXPAND_STEP)),
    );
    // 行の選択とたたみこみは行の位置で持っているので、行が増えたら解除する
    setLineSelection(null);
    setIndentFolds((prev) => {
      const next = new Map(prev);
      next.delete(file.path);
      return next;
    });
  };

  const foldRegionsByPath = useMemo(() => {
    const map = new Map<string, FoldRegion[]>();
    for (const f of allFiles) {
      map.set(f.path, foldRegions(linesOf(f), FOLD_MIN_LINES, FOLD_TAB_WIDTH));
    }
    return map;
  }, [allFiles, linesOf]);

  const toggleIndentFold = (path: string, headIdx: number) => {
    setIndentFolds((prev) => {
      const current = new Set(prev.get(path) ?? EMPTY_FOLDS);
      if (current.has(headIdx)) {
        current.delete(headIdx);
      } else {
        current.add(headIdx);
      }
      return new Map(prev).set(path, current);
    });
  };

  const handleExpand = (file: DiffFile, gap: Gap, direction: ExpandDirection) => {
    const state = fileContents.get(file.path);
    if (state?.content != null) {
      applyExpand(file, gap, state.content, direction);
      return;
    }
    if (state?.loading) {
      return;
    }
    // 全文は、そのファイルで最初に広げたときに取得する
    setFileContents((prev) => new Map(prev).set(file.path, { loading: true, error: null, content: null }));
    fetchPrFileContent(repo, prNumber, file.path)
      .then((content) => {
        setFileContents((prev) => new Map(prev).set(file.path, { loading: false, error: null, content }));
        applyExpand(file, gap, content, direction);
      })
      .catch((e) =>
        setFileContents((prev) =>
          new Map(prev).set(file.path, {
            loading: false,
            error: e instanceof Error ? e.message : "取得に失敗しました",
            content: null,
          }),
        ),
      );
  };

  const viewedCount = useMemo(
    () =>
      countViewed(
        allFiles.map((f) => f.path),
        viewedStates,
      ),
    [allFiles, viewedStates],
  );

  const selectedAnchor = useMemo(() => {
    if (!lineSelection) {
      return null;
    }
    const file = allFiles.find((f) => f.path === lineSelection.path);
    const [lo, hi] = selectionRange(lineSelection);
    return file ? buildThreadAnchor({ ...file, lines: linesOf(file) }, lo, hi) : null;
  }, [lineSelection, allFiles, linesOf]);

  const handleStartThread = () => {
    if (!selectedAnchor) {
      return;
    }
    if (!threads[selectedAnchor.key]) {
      setPending(selectedAnchor);
    }
    setLineSelection(null);
  };

  const threadsEndingAt = (path: string, label: string | null) => {
    if (!label) {
      return [];
    }
    const list: { anchor: ThreadAnchor; messages: ThreadMessage[] }[] = Object.values(threads)
      .filter((t) => t.path === path && t.end === label)
      .map(({ messages, ...anchor }) => ({ anchor, messages }));
    if (pending && pending.path === path && pending.end === label && !threads[pending.key]) {
      list.push({ anchor: pending, messages: [] });
    }
    return list;
  };

  if (loading) {
    return <div className="diff-panel-status">diff を読み込み中…</div>;
  }
  if (error) {
    return <div className="diff-panel-status diff-panel-error">{error}</div>;
  }
  if (!diff) {
    return <div className="diff-panel-status">差分なし</div>;
  }

  const fontSizeControls = (
    <span className="diff-font-size">
      <button
        type="button"
        className="diff-font-size-btn"
        onClick={() => changeFontSize(-1)}
        title="コードの文字を小さくする"
      >
        A-
      </button>
      <span className="diff-font-size-value">{fontSize}px</span>
      <button
        type="button"
        className="diff-font-size-btn"
        onClick={() => changeFontSize(1)}
        title="コードの文字を大きくする"
      >
        A+
      </button>
    </span>
  );

  const filterInputs = (
    <>
      <div className="diff-filter-input-wrap">
        <FolderOpen size={14} className="diff-filter-icon" />
        <input
          type="text"
          className="diff-filter-input"
          placeholder="パス / ファイル名で絞り込み…"
          value={pathQuery}
          onChange={(e) => setPathQuery(e.target.value)}
        />
      </div>
      <div className="diff-filter-input-wrap">
        <Search size={14} className="diff-filter-icon" />
        <input
          type="text"
          className="diff-filter-input"
          placeholder="テキストで絞り込み…"
          value={textQuery}
          onChange={(e) => setTextQuery(e.target.value)}
        />
      </div>
    </>
  );

  return (
    <div className="diff-panel">
      <div className="diff-filter-bar">
        {filterInputs}
        {/* モバイルでは入力欄がドロワーにあるので、絞り込み中の条件をここに出す */}
        {(pathQuery || textQuery) && (
          <span className="diff-filter-active">
            <span className="diff-filter-active-terms">
              {pathQuery && (
                <span className="diff-filter-active-term">
                  <FolderOpen size={12} />
                  {pathQuery}
                </span>
              )}
              {textQuery && (
                <span className="diff-filter-active-term">
                  <Search size={12} />
                  {textQuery}
                </span>
              )}
            </span>
            <button
              type="button"
              className="diff-filter-clear"
              onClick={() => {
                setPathQuery("");
                setTextQuery("");
              }}
              aria-label="絞り込みを解除"
            >
              ×
            </button>
          </span>
        )}
        {drawerSlot &&
          createPortal(
            <>
              <h2 className="filter-drawer-title">
                <Search size={16} />
                Diff絞り込み
              </h2>
              <div className="drawer-diff-filter">{filterInputs}</div>
              <h2 className="filter-drawer-title">
                <Type size={16} />
                文字サイズ
              </h2>
              <div className="drawer-diff-filter">{fontSizeControls}</div>
            </>,
            drawerSlot,
          )}
        <span className="diff-filter-count">
          <FileText size={12} />
          {filteredFiles.length}/{allFiles.length}
        </span>
        {pullRequestId && (
          <span className="diff-viewed-count">
            {viewedCount.viewed} / {viewedCount.total} files viewed
          </span>
        )}
        {fontSizeControls}
      </div>

      <div className="diff-panel-content">
        {filteredFiles.length === 0 ? (
          <div className="diff-panel-status">一致するファイルがありません</div>
        ) : (
          filteredFiles.map((file, i) => {
            const collapsed = collapsedFiles.has(file.path);
            const { dirPath } = pathStructure(file.path, null);
            const fileLines = linesOf(file);
            const contentState = fileContents.get(file.path);
            const gaps = gapsOf(fileLines, contentState?.content != null ? lineCount(contentState.content) : null);
            const tailGap = gaps.find((g) => g.hunkIdx === null);
            // 取得できるまでと、取得に失敗したときは操作を出さない
            const docByHunk =
              godoc.data && isDocPeekTarget(file.path)
                ? docItemsByHunk(file.path, fileLines, godoc.data)
                : EMPTY_DOC_BY_HUNK;
            const regions = foldRegionsByPath.get(file.path) ?? [];
            const regionByHead = new Map(regions.map((r) => [r.headIdx, r]));
            const folded = indentFolds.get(file.path) ?? EMPTY_FOLDS;
            // 広げて hunk の行が消えても番号が変わらないよう、最初の diff で数えて行そのものに結び付ける
            const positionByHunk = new Map(
              [...hunkPositions(file.lines)].map(([idx, pos]) => [file.lines[idx], pos] as const),
            );
            const expandControls = (gap: Gap | undefined) =>
              gap && (
                <ExpandControls
                  gap={gap}
                  loading={contentState?.loading ?? false}
                  error={contentState?.error ?? null}
                  onExpand={(direction) => handleExpand(file, gap, direction)}
                />
              );
            return (
              <div key={i} className="diff-file">
                <div
                  className="diff-file-header"
                  data-file-header={file.path}
                  data-dir-color={dirPath === null ? undefined : dirColorIndex(dirPath, DIR_PALETTE_SIZE)}
                  onClick={() => handleFileHeaderClick(file.path)}
                >
                  <button
                    type="button"
                    className="diff-collapse-toggle"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCollapse(file.path);
                    }}
                  >
                    {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                  </button>
                  <DiffFilePath path={file.path} prevPath={filteredFiles[i - 1]?.path ?? null} />
                  {isMarkdown(file.path) && (
                    <span className="diff-md-mode" onClick={(e) => e.stopPropagation()}>
                      {MD_MODES.map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          className={`diff-md-mode-btn${mdModeOf(file.path) === mode ? " active" : ""}`}
                          onClick={() => setMdMode(file.path, mode)}
                        >
                          {mode}
                        </button>
                      ))}
                    </span>
                  )}
                  <span className="diff-file-stats">
                    {file.additions > 0 && <span className="diff-stat-add">+{file.additions}</span>}
                    {file.deletions > 0 && <span className="diff-stat-del">-{file.deletions}</span>}
                  </span>
                  {pullRequestId && (
                    <span className="diff-viewed" onClick={(e) => e.stopPropagation()}>
                      {viewedStates[file.path] === "DISMISSED" && (
                        <span className="diff-viewed-dismissed">Changed since last view</span>
                      )}
                      <label className={`diff-viewed-toggle${viewedStates[file.path] === "VIEWED" ? " checked" : ""}`}>
                        <input
                          type="checkbox"
                          checked={viewedStates[file.path] === "VIEWED"}
                          onChange={(e) => toggleViewed(file.path, e.target.checked)}
                        />
                        <span className="diff-viewed-label">Viewed</span>
                      </label>
                    </span>
                  )}
                </div>
                {headerMenu === file.path && (
                  <div className="diff-header-menu">
                    <button
                      type="button"
                      className="diff-header-menu-btn"
                      onClick={() => {
                        setHeaderMenu(null);
                        onFileHeaderClick?.(file.path);
                      }}
                    >
                      チャットへ移動
                    </button>
                    <button
                      type="button"
                      className="diff-header-menu-btn"
                      onClick={() => {
                        setHeaderMenu(null);
                        setDocPeek(null);
                        setPathToast((prev) => togglePathToast(prev, file.path));
                      }}
                    >
                      階層を見る
                    </button>
                  </div>
                )}
                {!collapsed && mdModeOf(file.path) === "preview" && (
                  <MarkdownPreview
                    repo={repo}
                    prNumber={prNumber}
                    path={file.path}
                    lines={file.lines}
                    fontSize={fontSize}
                  />
                )}
                {!collapsed && mdModeOf(file.path) === "slide" && (
                  <MarpPreview repo={repo} prNumber={prNumber} path={file.path} fontSize={fontSize} />
                )}
                {!collapsed && mdModeOf(file.path) === "raw" && (
                  <div className="diff-file-body" data-path={file.path} style={{ fontSize }}>
                    {visibleRows(fileLines.length, regions, folded).map((row) => {
                      if (row.kind === "folded") {
                        const { region } = row;
                        const threadCount = fileLines
                          .slice(region.startIdx, region.endIdx + 1)
                          .reduce((n, l) => n + threadsEndingAt(file.path, lineLabel(l)).length, 0);
                        return (
                          <FoldedRow
                            key={`folded-${region.headIdx}`}
                            region={region}
                            threadCount={threadCount}
                            onOpen={() => toggleIndentFold(file.path, region.headIdx)}
                          />
                        );
                      }
                      const j = row.idx;
                      const line = fileLines[j];
                      const headRegion = regionByHead.get(j);
                      return (
                        <Fragment key={j}>
                          <DiffLineRow
                            line={line}
                            idx={j}
                            selected={isLineSelected(lineSelection, file.path, j)}
                            highlightedHtml={highlightedLines.get(file.path)?.[j] ?? ""}
                            hunkControls={
                              <>
                                {expandControls(gaps.find((g) => g.hunkIdx === j))}
                                {docByHunk.has(j) && (
                                  <DocPeekButton
                                    onClick={() => {
                                      const key = `${file.path}:${j}`;
                                      setPathToast(null);
                                      setDocPeek((prev) =>
                                        prev?.key === key ? null : { key, items: docByHunk.get(j) ?? [] },
                                      );
                                    }}
                                  />
                                )}
                              </>
                            }
                            hunkPosition={positionByHunk.get(line)}
                            onNumClick={(shiftKey) =>
                              setLineSelection((prev) => clickLine(prev, file.path, j, shiftKey))
                            }
                            foldToggle={
                              headRegion && {
                                folded: folded.has(j),
                                onToggle: () => toggleIndentFold(file.path, j),
                              }
                            }
                          />
                          {selectedAnchor &&
                            lineSelection?.path === file.path &&
                            selectionRange(lineSelection)[1] === j && (
                              <button
                                type="button"
                                className="quote-floating-btn diff-line-ask-btn"
                                onClick={handleStartThread}
                              >
                                <MessageSquarePlus size={14} />
                                この行について質問
                              </button>
                            )}
                          {threadsEndingAt(file.path, lineLabel(line)).map(({ anchor, messages }) => (
                            <DiffThreadView
                              key={anchor.key}
                              anchor={anchor}
                              title={formatLineRange(anchor.start, anchor.end)}
                              placeholder="この行について質問…"
                              target={{ diffThread: anchor }}
                              messages={messages}
                              repo={repo}
                              prNumber={prNumber}
                              prTitle={prTitle}
                              prBody={prBody}
                              onAppend={handleAppend}
                              onDelete={handleDelete}
                              onCancel={() => setPending(null)}
                            />
                          ))}
                        </Fragment>
                      );
                    })}
                    {/* 末尾の間の操作は、最後の hunk の下に専用の行を出して載せる */}
                    {tailGap && (
                      <div className="diff-line diff-line-hunk diff-line-expand-tail">
                        <span className="diff-line-num" />
                        <span className="diff-line-num" />
                        <span className="diff-line-marker" />
                        <span className="diff-line-content">{expandControls(tailGap)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
      {pathToast &&
        createPortal(
          <div
            key={pathToast.id}
            className="diff-path-toast diff-tree-toast"
            role="status"
            onClick={() => setPathToast(null)}
          >
            {treeContextRows(
              allFiles.map((f) => f.path),
              pathToast.path,
              TREE_TOAST_LIMIT,
              viewedStates,
            ).map((row, i) => (
              <div key={i} className={`diff-tree-row diff-tree-${row.kind}`} style={{ paddingLeft: `${row.depth}em` }}>
                {treeRowLabel(row, pullRequestId !== null)}
              </div>
            ))}
          </div>,
          document.body,
        )}
      {docPeek &&
        createPortal(
          <div
            key={docPeek.key}
            className="diff-path-toast diff-tree-toast diff-doc-toast"
            role="status"
            onClick={() => setDocPeek(null)}
          >
            {docPeek.items.map((item) => (
              <ItemView key={`${item.kind}:${item.name}`} item={item} />
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}

// hunk の行に出す、その hunk を含む宣言のドキュメントを開く操作
function DocPeekButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="diff-expand-btn diff-doc-peek-btn"
      title="この変更を含む宣言のドキュメントを開く"
      aria-label="この変更を含む宣言のドキュメントを開く"
      onClick={onClick}
    >
      <BookOpen size={14} />
    </button>
  );
}

// パスを階層ごとの span に分ける。スマホ幅だけ CSS で直前のファイルと変わった階層を強調する
function DiffFilePath({ path, prevPath }: { path: string; prevPath: string | null }) {
  const { dirs, fileName } = pathStructure(path, prevPath);
  return (
    <span className="diff-file-path">
      <span className="diff-path-inner">
        {dirs.map((dir, i) => (
          <Fragment key={i}>
            <span className={dir.shared ? "diff-path-dir" : "diff-path-dir diff-path-dir-changed"}>{dir.name}</span>
            <span className="diff-path-sep">/</span>
          </Fragment>
        ))}
        <span className="diff-path-file">{fileName}</span>
      </span>
    </span>
  );
}

// diff の1行。hunk の行には広げる操作を載せる
function DiffLineRow({
  line,
  idx,
  selected,
  highlightedHtml,
  hunkControls,
  onNumClick,
  foldToggle,
  hunkPosition,
}: {
  line: DiffLine;
  idx: number;
  selected: boolean;
  highlightedHtml: string;
  hunkControls: React.ReactNode;
  onNumClick: (shiftKey: boolean) => void;
  // ブロックの始まりの行にだけ渡す、たたみこみの開け閉め
  foldToggle?: { folded: boolean; onToggle: () => void };
  // hunk の行が、このファイルで何番目か
  hunkPosition?: HunkPosition;
}) {
  return (
    <div data-line-idx={idx} className={`diff-line diff-line-${line.type}${selected ? " diff-line-selected" : ""}`}>
      {[line.oldLine, line.newLine].map((num, side) => (
        <span
          key={side}
          className={`diff-line-num${line.type === "hunk" ? "" : " diff-line-num-selectable"}`}
          // Shift+クリックでコードの文字まで選択されないようにする
          onMouseDown={(e) => e.shiftKey && e.preventDefault()}
          onClick={(e) => {
            if (line.type !== "hunk") {
              onNumClick(e.shiftKey);
            }
          }}
        >
          {num ?? ""}
        </span>
      ))}
      {/* 行番号は押すと質問する行を選ぶので、たたみこみの印は「+/-」の欄に置く */}
      <span className="diff-line-marker">
        {foldToggle ? (
          <button
            type="button"
            className="diff-indent-fold-toggle"
            aria-label={foldToggle.folded ? "ブロックを開く" : "ブロックをたたむ"}
            aria-expanded={!foldToggle.folded}
            onClick={foldToggle.onToggle}
          >
            {foldToggle.folded ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          </button>
        ) : line.type === "add" ? (
          "+"
        ) : line.type === "del" ? (
          "-"
        ) : line.type === "hunk" ? (
          ""
        ) : (
          " "
        )}
      </span>
      {line.type === "hunk" ? (
        <span className="diff-line-content diff-hunk-content">
          {hunkControls}
          <HunkHeaderText content={line.content} position={hunkPosition} />
        </span>
      ) : (
        <span className="diff-line-content" dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
      )}
    </div>
  );
}

// hunk の行の文字列を、番号・行番号の範囲・git が付けた文字列に分ける。
// PC 幅では番号・範囲・文字列をすべて出し、スマホ幅では範囲を隠して番号と文字列を出す（App.css）
function HunkHeaderText({ content, position }: { content: string; position?: HunkPosition }) {
  const [wrapped, setWrapped] = useState(false);
  const header = parseHunkHeader(content);
  if (!header) {
    return <>{content}</>;
  }
  const range = content.slice(0, content.length - header.section.length);
  return (
    <span
      className={`diff-hunk-header${wrapped ? " diff-hunk-header-wrapped" : ""}`}
      onClick={() => setWrapped((w) => !w)}
    >
      {position && position.total > 1 && (
        <span className="diff-hunk-pos">
          {position.index}/{position.total}
        </span>
      )}
      <span className="diff-hunk-range">{range}</span>
      {header.section && <span className="diff-hunk-section">{header.section}</span>}
    </span>
  );
}

// たたみこんだブロックの代わりに出す行。押すと開く
function FoldedRow({ region, threadCount, onOpen }: { region: FoldRegion; threadCount: number; onOpen: () => void }) {
  const hidden = region.endIdx - region.startIdx + 1;
  return (
    <button type="button" className="diff-line diff-line-folded" onClick={onOpen} aria-label={`${hidden} 行を開く`}>
      <span className="diff-line-num" />
      <span className="diff-line-num" />
      <span className="diff-line-marker" />
      <span className="diff-line-content">
        … {hidden} 行{region.additions > 0 && <span className="diff-stat-add"> +{region.additions}</span>}
        {region.deletions > 0 && <span className="diff-stat-del"> -{region.deletions}</span>}
        {threadCount > 0 && (
          <span className="diff-folded-threads">
            <MessageSquarePlus size={12} /> {threadCount}
          </span>
        )}
      </span>
    </button>
  );
}

// hunk の間を広げる操作。末尾の間は下に hunk が無いので「上へ」を出さない
function ExpandControls({
  gap,
  loading,
  error,
  onExpand,
}: {
  gap: Gap;
  loading: boolean;
  error: string | null;
  onExpand: (direction: ExpandDirection) => void;
}) {
  const isTail = gap.hunkIdx === null;
  const size = gap.newEnd === null ? null : gap.newEnd - gap.newStart + 1;
  const directions: ExpandDirection[] =
    size === null ? ["down"] : size <= EXPAND_STEP ? ["all"] : isTail ? ["down", "all"] : ["up", "down", "all"];
  const labels: Record<ExpandDirection, string> = {
    up: `上へ ${EXPAND_STEP} 行広げる`,
    down: `下へ ${EXPAND_STEP} 行広げる`,
    all: size === null ? "すべて広げる" : `すべて広げる（${size} 行）`,
  };
  const icons: Record<ExpandDirection, React.ReactNode> = {
    up: <ChevronUp size={14} />,
    down: <ChevronDown size={14} />,
    all: <ChevronsUpDown size={14} />,
  };
  return (
    <span className="diff-expand">
      {directions.map((direction) => (
        <button
          key={direction}
          type="button"
          className="diff-expand-btn"
          disabled={loading}
          title={labels[direction]}
          aria-label={labels[direction]}
          onClick={() => onExpand(direction)}
        >
          {icons[direction]}
        </button>
      ))}
      {error && <span className="diff-expand-error">取得に失敗しました。もう一度押してください</span>}
    </span>
  );
}

// viewed の状態が取れていないときは、数と印を出さず今までどおりにする
function treeRowLabel(row: TreeContextRow, showViewed: boolean): string {
  const progress = (viewed: number, total: number) => `  ${viewed}/${total}${viewed === total ? " ✓" : ""}`;
  switch (row.kind) {
    case "ancestor":
      return `${row.name}/${showViewed ? progress(row.viewed, row.total) : ""}`;
    case "sibling-dir":
      return `${row.name}/${showViewed ? progress(row.viewed, row.total) : `  ${row.total}`}`;
    case "more":
      return `他 ${row.count} 件`;
    default:
      return `${row.name}${showViewed && row.viewed ? "  ✓" : ""}`;
  }
}
