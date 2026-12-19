import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { marked } from "marked";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FileDiff,
  FileText,
  FolderTree,
  MessageSquareQuote,
  PanelLeft,
  PanelRight,
  X,
} from "lucide-react";
import { FileTree } from "./FileTree";
import { toggleFolderSelection } from "./file-tree";
import { isSectionContentShown, type MobilePreview } from "./mobile-preview";
import { ChatPanel } from "../chat/ChatPanel";
import { DiffPanel } from "../pr-diff/DiffPanel";
import { MarpDeck } from "../pr-diff/MarpPreview";
import { embedAttachmentMedia } from "./attachment-media";
import { renderMarkdown } from "../markdown/safe-html";
import { renderMermaidBlocks } from "../mermaid/render-mermaid";
import { ChangeSurface } from "../insights/change-surface/ChangeSurface";
import { AstAnalysis } from "../insights/ast-analysis/AstAnalysis";
import { CallGraph } from "../insights/call-graph/CallGraph";
import { ApiPreview } from "../insights/api-preview/ApiPreview";
import { GoDocPreview } from "../insights/godoc-preview/GoDocPreview";
import { TestsPreview } from "../insights/tests-preview/TestsPreview";
import {
  toggleLeft,
  toggleRight,
  gridColumns,
  parseRightTab,
  type PaneVisibility,
  type RightTab,
} from "./pane-visibility";
import { appStorage } from "../../app-storage";
import { useReviewActivity } from "../review-activity/useReviewActivity";
import { ReviewActivityLog } from "../review-activity/ReviewActivityLog";

marked.setOptions({ gfm: true, breaks: true });

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const GITHUB_IMAGE_HOSTS = [
  "https://user-images.githubusercontent.com/",
  "https://private-user-images.githubusercontent.com/",
  "https://github.com/user-attachments/assets/",
];

function proxyImageUrls(html: string): string {
  return html.replace(/<img\s+([^>]*?)src="(https:\/\/[^"]+)"([^>]*?)>/g, (_match, before, src, after) => {
    if (GITHUB_IMAGE_HOSTS.some((h) => src.startsWith(h))) {
      return `<img ${before}src="/api/image-proxy?url=${encodeURIComponent(src)}"${after}>`;
    }
    return _match;
  });
}

const renderer = new marked.Renderer();
const originalCode = renderer.code.bind(renderer);
renderer.code = (token: Parameters<typeof originalCode>[0]) => {
  if (token.lang === "mermaid") {
    return `<pre class="mermaid">${escapeHtml(token.text)}</pre>`;
  }
  return originalCode(token);
};
marked.use({ renderer });

type PrComment = {
  author: { login: string };
  body: string;
  createdAt: string;
};

type Detection = {
  index: number;
  line: number;
  column: number;
  word: string;
  message: string;
};

type HumanizeResult = {
  rewritten: string;
  before: Detection[];
  after: Detection[];
  replaced: { from: string; to: string; index: number }[];
};

type PrDetailData = {
  number: number;
  title: string;
  body: string;
  files: { path: string; additions: number; deletions: number }[];
  comments: PrComment[];
};

type Props = {
  repo: string;
  prNumber: number;
  onBack: () => void;
  onTitleChange?: (title: string | null) => void;
  onLoaded?: (title: string) => void;
  toolbarHidden?: boolean;
  // タブで裏に回っているときは false。ページタイトルの更新をやめる
  active?: boolean;
  // モバイルでペイン切替を出すヘッダ内の置き場所
  headerPaneSlot?: HTMLElement | null;
  // モバイルで diff の絞り込み欄を出すサイドドロワー内の置き場所
  drawerDiffSlot?: HTMLElement | null;
  // モバイルでスライド・本文・コメントを開くボタンを出すサイドドロワー内の置き場所
  drawerDetailSlot?: HTMLElement | null;
  onCloseDrawer?: () => void;
};

export function PrDetail({
  repo,
  prNumber,
  onBack,
  onTitleChange,
  onLoaded,
  toolbarHidden = false,
  active = true,
  headerPaneSlot = null,
  drawerDiffSlot = null,
  drawerDetailSlot = null,
  onCloseDrawer,
}: Props) {
  const storagePrefix = `gh-chillbox:${repo}:${prNumber}`;
  const [data, setData] = useState<PrDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filesOpen, setFilesOpen] = useState(() => {
    try {
      return appStorage.getItem(`${storagePrefix}:filesOpen`) !== "false";
    } catch {
      return true;
    }
  });
  const [mobilePreview, setMobilePreview] = useState<MobilePreview | null>(null);
  const [slidesOpen, setSlidesOpen] = useState(() => {
    try {
      return appStorage.getItem(`${storagePrefix}:slidesOpen`) !== "false";
    } catch {
      return true;
    }
  });
  const [bodyOpen, setBodyOpen] = useState(() => {
    try {
      return appStorage.getItem(`${storagePrefix}:bodyOpen`) !== "false";
    } catch {
      return true;
    }
  });
  const [commentsOpen, setCommentsOpen] = useState(() => {
    try {
      return appStorage.getItem(`${storagePrefix}:commentsOpen`) !== "false";
    } catch {
      return true;
    }
  });
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [quotedText, setQuotedText] = useState<string | null>(null);
  const [quotedFromRewritten, setQuotedFromRewritten] = useState(false);
  // タブ状態は localStorage に保存しない（復元するとPRを開くたびに claude -p が走るため）
  const [bodyTab, setBodyTab] = useState<"raw" | "natural">("raw");
  const [humanized, setHumanized] = useState<HumanizeResult | null>(null);
  const [humanizing, setHumanizing] = useState(false);
  const [humanizeError, setHumanizeError] = useState<string | null>(null);
  // 右ペインは初期表示から開き、Diff タブを見せる
  const [chatOpen, setChatOpen] = useState(true);
  const [leftOpen, setLeftOpen] = useState(() => {
    try {
      return appStorage.getItem(`${storagePrefix}:leftOpen`) !== "false";
    } catch {
      return true;
    }
  });
  const applyPane = useCallback(
    (next: PaneVisibility) => {
      setLeftOpen(next.left);
      setChatOpen(next.right);
      try {
        appStorage.setItem(`${storagePrefix}:leftOpen`, String(next.left));
      } catch {}
    },
    [storagePrefix],
  );
  const [activeTab, setActiveTabState] = useState<RightTab>(() => {
    try {
      return parseRightTab(appStorage.getItem(`${storagePrefix}:rightTab`));
    } catch {
      return "diff";
    }
  });
  const setActiveTab = useCallback(
    (tab: RightTab) => {
      setActiveTabState(tab);
      try {
        appStorage.setItem(`${storagePrefix}:rightTab`, tab);
      } catch {}
    },
    [storagePrefix],
  );
  const [insightTab, setInsightTab] = useState<"surface" | "ast" | "callgraph" | "api" | "godoc" | "tests">("tests");
  const [floatingBtn, setFloatingBtn] = useState<{ x: number; y: number; text: string; fromBody: boolean } | null>(
    null,
  );
  const [mermaidModal, setMermaidModal] = useState<string | null>(null);
  const [modalScale, setModalScale] = useState(1);
  const bodyRef = useRef<HTMLDivElement>(null);
  const commentsRef = useRef<HTMLDivElement>(null);
  const treeWrapRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<HTMLDivElement>(null);
  const { log: activityLog, record: recordActivity } = useReviewActivity(repo, prNumber, active, layoutRef);
  const [activityOpen, setActivityOpen] = useState(() => {
    try {
      return appStorage.getItem(`${storagePrefix}:activityOpen`) === "true";
    } catch {
      return false;
    }
  });

  const handleFileClick = useCallback(
    (path: string, e: React.MouseEvent) => {
      setQuotedText(null);
      setFloatingBtn(null);
      setSelectedFiles((prev) => {
        const next = new Set(e.metaKey || e.ctrlKey ? prev : []);
        if (next.has(path)) {
          next.delete(path);
        } else {
          next.add(path);
        }
        return next;
      });
      // Diff タブを開いているときは、選んだファイルの差分までスクロールする(複数選択中は動かさない)
      if (activeTab === "diff" && !(e.metaKey || e.ctrlKey)) {
        const header = layoutRef.current?.querySelector(`.diff-panel-content [data-file-header="${CSS.escape(path)}"]`);
        header?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [activeTab],
  );

  const allFilePaths = useMemo(() => (data ? data.files.map((f) => f.path) : []), [data]);

  const handleSelectAll = useCallback(() => {
    setSelectedFiles((prev) => {
      if (prev.size === allFilePaths.length) {
        return new Set();
      }
      return new Set(allFilePaths);
    });
  }, [allFilePaths]);

  const handleFolderToggle = useCallback((paths: string[]) => {
    setQuotedText(null);
    setFloatingBtn(null);
    setSelectedFiles((prev) => toggleFolderSelection(prev, paths));
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedFiles(new Set());
    setQuotedText(null);
    setQuotedFromRewritten(false);
    setFloatingBtn(null);
  }, []);

  const handleTextMouseUp = useCallback(() => {
    const sel = window.getSelection();
    const text = sel?.toString().trim();
    if (!sel || !text) {
      setFloatingBtn(null);
      return;
    }
    const inBody = bodyRef.current?.contains(sel.anchorNode);
    const inComments = commentsRef.current?.contains(sel.anchorNode);
    if (!inBody && !inComments) {
      setFloatingBtn(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    setFloatingBtn({ x: rect.left + rect.width / 2, y: rect.top - 8, text, fromBody: !!inBody });
  }, []);

  const handleQuote = useCallback(() => {
    if (!floatingBtn) {
      return;
    }
    setSelectedFiles(new Set());
    setQuotedText(floatingBtn.text);
    // 書き換え後タブからの引用は原文に存在しないので、chat 側でその旨を伝える
    setQuotedFromRewritten(floatingBtn.fromBody && bodyTab === "natural");
    setFloatingBtn(null);
    // 全画面表示のまま引用すると Chat が見えないので閉じる
    setMobilePreview(null);
    window.getSelection()?.removeAllRanges();
  }, [floatingBtn, bodyTab]);

  useEffect(() => {
    const dismiss = (e: MouseEvent) => {
      if (floatingBtn && !(e.target as HTMLElement).closest(".quote-floating-btn")) {
        setTimeout(() => {
          const sel = window.getSelection()?.toString().trim();
          if (!sel) {
            setFloatingBtn(null);
          }
        }, 0);
      }
    };
    document.addEventListener("mousedown", dismiss);
    return () => document.removeEventListener("mousedown", dismiss);
  }, [floatingBtn]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setBodyTab("raw");
    setHumanized(null);
    setHumanizeError(null);
    const params = new URLSearchParams({ repo, number: String(prNumber) });
    fetch(`/api/pr-detail?${params}`)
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
        setData(d);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "取得に失敗しました"))
      .finally(() => setLoading(false));
  }, [repo, prNumber]);

  useEffect(() => {
    if (data?.title) {
      onLoaded?.(data.title);
    }
  }, [data?.title, onLoaded]);

  useEffect(() => {
    if (!active) {
      return;
    }
    if (data?.title) {
      document.title = `${data.title} #${data.number} - ChillBox`;
      onTitleChange?.(`${data.title} #${data.number}`);
    }
    return () => {
      document.title = "gh-chillbox";
      onTitleChange?.(null);
    };
  }, [active, data?.title, data?.number, onTitleChange]);

  const runHumanize = useCallback(async () => {
    if (!data?.body) {
      return;
    }
    setHumanizing(true);
    setHumanizeError(null);
    try {
      const res = await fetch("/api/pr-body/humanize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo, prNumber, body: data.body }),
      });
      const d = await res.json();
      if (!res.ok || d.error) {
        throw new Error(d.error ?? `API error: ${res.status}`);
      }
      setHumanized(d);
    } catch (e) {
      setHumanizeError(e instanceof Error ? e.message : "書き換えに失敗しました");
    } finally {
      setHumanizing(false);
    }
  }, [data?.body, repo, prNumber]);

  const handleNaturalTab = useCallback(() => {
    setBodyTab("natural");
    if (!humanized && !humanizing) {
      runHumanize();
    }
  }, [humanized, humanizing, runHumanize]);

  const bodySource = bodyTab === "natural" ? (humanized?.rewritten ?? "") : (data?.body ?? "");
  const rawBodyHtml = useMemo(
    () => (bodySource ? embedAttachmentMedia(proxyImageUrls(renderMarkdown(bodySource))) : ""),
    [bodySource],
  );
  const [renderedBody, setRenderedBody] = useState("");

  useEffect(() => {
    if (!rawBodyHtml) {
      setRenderedBody("");
      return;
    }
    let cancelled = false;
    (async () => {
      const div = document.createElement("div");
      div.innerHTML = rawBodyHtml as string;
      await renderMermaidBlocks(div.querySelectorAll("pre.mermaid"), `mmd-${prNumber}`);
      if (!cancelled) {
        setRenderedBody(div.innerHTML);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rawBodyHtml, prNumber]);

  const handleMermaidClick = useCallback((e: React.MouseEvent) => {
    const pre = (e.target as HTMLElement).closest("pre.mermaid[data-rendered]");
    if (pre) {
      setMermaidModal(pre.innerHTML);
      setModalScale(1.5);
    }
  }, []);

  useEffect(() => {
    if (!mermaidModal) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMermaidModal(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mermaidModal]);

  const handleDiffFileHeaderClick = useCallback(
    (path: string) => {
      if (!leftOpen) {
        applyPane({ left: true, right: true });
      }
      if (!filesOpen) {
        setFilesOpen(true);
        try {
          appStorage.setItem(`${storagePrefix}:filesOpen`, "true");
        } catch {}
      }
      requestAnimationFrame(() => {
        const el = treeWrapRef.current?.querySelector(`[data-filepath="${CSS.escape(path)}"]`);
        el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    },
    [filesOpen, storagePrefix, leftOpen, applyPane],
  );

  useEffect(() => {
    if (selectedFiles.size > 0 || quotedText) {
      setChatOpen(true);
      setActiveTab("chat");
    }
  }, [selectedFiles.size, quotedText, setActiveTab]);

  const selectedArray = [...selectedFiles];
  const hasChat = chatOpen;
  const pane: PaneVisibility = { left: leftOpen, right: chatOpen };

  const SPLIT_STORAGE_KEY = "gh-chillbox:split-ratio";
  const [splitRatio, setSplitRatio] = useState(() => {
    try {
      const stored = appStorage.getItem(SPLIT_STORAGE_KEY);
      return stored ? parseFloat(stored) : 50;
    } catch {
      return 50;
    }
  });
  const draggingRef = useRef(false);

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    const onMove = (ev: MouseEvent) => {
      if (!draggingRef.current || !layoutRef.current) {
        return;
      }
      const rect = layoutRef.current.getBoundingClientRect();
      const ratio = ((ev.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(20, Math.min(80, ratio));
      setSplitRatio(clamped);
    };
    const onUp = () => {
      draggingRef.current = false;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      setSplitRatio((r) => {
        try {
          appStorage.setItem(SPLIT_STORAGE_KEY, String(r));
        } catch {}
        return r;
      });
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, []);

  const mobileSectionClass = (section: MobilePreview) =>
    `pr-detail-section mobile-drawer-section${mobilePreview === section ? " mobile-preview-open" : ""}`;

  const previewHeader = (section: MobilePreview, label: string) =>
    mobilePreview === section && (
      <div className="mobile-preview-header">
        <span className="mobile-preview-title">{label}</span>
        <button
          type="button"
          className="mobile-preview-close"
          onClick={() => setMobilePreview(null)}
          aria-label="閉じる"
        >
          <X size={18} />
        </button>
      </div>
    );

  const openMobilePreview = (section: MobilePreview) => {
    // 左ペインを隠していると全画面表示も見えないので、開き直す
    if (!leftOpen) {
      applyPane({ left: true, right: true });
    }
    setMobilePreview(section);
    onCloseDrawer?.();
  };

  const paneToggles = (
    <div className="pane-toggles">
      <button
        type="button"
        className={`pane-toggle${pane.left ? " active" : ""}`}
        onClick={() => applyPane(toggleLeft(pane))}
        aria-pressed={pane.left}
        title="変更ファイル・コメントの表示切替"
      >
        <PanelLeft size={16} className="pane-icon-wide" />
        <FolderTree size={16} className="pane-icon-narrow" />
      </button>
      <button
        type="button"
        className={`pane-toggle${pane.right ? " active" : ""}`}
        onClick={() => applyPane(toggleRight(pane))}
        aria-pressed={pane.right}
        title="Chat / Diff / Insight の表示切替"
      >
        <PanelRight size={16} className="pane-icon-wide" />
        <FileDiff size={16} className="pane-icon-narrow" />
      </button>
    </div>
  );

  return (
    <div
      className={`pr-detail-layout${hasChat ? " has-chat" : ""}`}
      ref={layoutRef}
      style={hasChat ? { gridTemplateColumns: gridColumns(pane, splitRatio) } : undefined}
    >
      <div className={`pane-toolbar${toolbarHidden ? " collapsed" : ""}`}>
        <button type="button" className="pr-detail-back" onClick={onBack}>
          <ArrowLeft size={16} />
          一覧に戻る
        </button>
        {paneToggles}
        {active && headerPaneSlot && createPortal(paneToggles, headerPaneSlot)}
        {active &&
          data &&
          drawerDetailSlot &&
          createPortal(
            <>
              <h2 className="filter-drawer-title">
                <FileText size={16} />
                PR詳細
              </h2>
              <button type="button" className="filter-btn" onClick={() => openMobilePreview("slides")}>
                スライド
              </button>
              <button type="button" className="filter-btn" onClick={() => openMobilePreview("body")}>
                本文
              </button>
              <button type="button" className="filter-btn" onClick={() => openMobilePreview("comments")}>
                コメント ({data.comments.length})
              </button>
            </>,
            drawerDetailSlot,
          )}
      </div>

      <div className={`pr-detail${pane.left ? "" : " pane-hidden"}`}>
        {loading && <div className="pr-detail-loading">読み込み中…</div>}
        {error && <div className="error">{error}</div>}

        {data && (
          <>
            <h2 className="pr-detail-title">
              {data.title}{" "}
              <a
                className="pr-detail-number"
                href={`https://github.com/${repo}/pull/${data.number}/changes`}
                target="_blank"
                rel="noopener noreferrer"
              >
                #{data.number}
              </a>
            </h2>

            <div className={mobileSectionClass("slides")}>
              {previewHeader("slides", "スライド")}
              <button
                type="button"
                className="pr-detail-accordion"
                onClick={() => {
                  const next = !slidesOpen;
                  setSlidesOpen(next);
                  try {
                    appStorage.setItem(`${storagePrefix}:slidesOpen`, String(next));
                  } catch {}
                }}
              >
                {slidesOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                スライド
              </button>
              {isSectionContentShown(slidesOpen, mobilePreview, "slides") &&
                (data.body ? <MarpDeck content={data.body} /> : <p className="pr-detail-empty">本文なし</p>)}
            </div>

            <div className="pr-detail-section">
              <div className="pr-detail-accordion-row">
                <button
                  type="button"
                  className="pr-detail-accordion"
                  onClick={() => {
                    const next = !filesOpen;
                    setFilesOpen(next);
                    try {
                      appStorage.setItem(`${storagePrefix}:filesOpen`, String(next));
                    } catch {}
                  }}
                >
                  {filesOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  変更ファイル ({data.files.length})
                  {selectedFiles.size > 0 && <span className="selected-count">{selectedFiles.size} 選択中</span>}
                </button>
                <input
                  type="checkbox"
                  className="select-all-checkbox"
                  title="全選択"
                  checked={selectedFiles.size === data.files.length && data.files.length > 0}
                  ref={(el) => {
                    if (el) {
                      el.indeterminate = selectedFiles.size > 0 && selectedFiles.size < data.files.length;
                    }
                  }}
                  onChange={handleSelectAll}
                />
              </div>
              {filesOpen && (
                <div className="pr-detail-tree-wrap" ref={treeWrapRef}>
                  <FileTree
                    files={data.files}
                    storagePrefix={storagePrefix}
                    selectedFiles={selectedFiles}
                    onFileClick={handleFileClick}
                    onFolderToggle={handleFolderToggle}
                  />
                </div>
              )}
            </div>

            <div className={mobileSectionClass("body")}>
              {previewHeader("body", "本文")}
              <button
                type="button"
                className="pr-detail-accordion"
                onClick={() => {
                  const next = !bodyOpen;
                  setBodyOpen(next);
                  try {
                    appStorage.setItem(`${storagePrefix}:bodyOpen`, String(next));
                  } catch {}
                }}
              >
                {bodyOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                本文
              </button>
              {isSectionContentShown(bodyOpen, mobilePreview, "body") &&
                (data.body ? (
                  <>
                    <div className="pr-body-tabs">
                      <button
                        type="button"
                        className={`pr-body-tab${bodyTab === "raw" ? " active" : ""}`}
                        onClick={() => setBodyTab("raw")}
                      >
                        原文
                      </button>
                      <button
                        type="button"
                        className={`pr-body-tab${bodyTab === "natural" ? " active" : ""}`}
                        onClick={handleNaturalTab}
                      >
                        AIぽさを無くす
                      </button>
                      {bodyTab === "natural" && humanized && (
                        <span className="pr-body-lint-summary">
                          AIっぽい語 {humanized.before.length}件 → {humanized.after.length}件
                          {humanized.replaced.length > 0 &&
                            `（置換: ${humanized.replaced.map((r) => `${r.from}→${r.to}`).join("、")}）`}
                        </span>
                      )}
                    </div>
                    {bodyTab === "natural" && humanizing ? (
                      <p className="pr-detail-empty">書き換え中…</p>
                    ) : bodyTab === "natural" && humanizeError ? (
                      <p className="pr-detail-empty">書き換えに失敗しました: {humanizeError}</p>
                    ) : (
                      <div
                        ref={bodyRef}
                        className="pr-detail-body markdown-body"
                        dangerouslySetInnerHTML={{ __html: renderedBody }}
                        onMouseUp={handleTextMouseUp}
                        onClick={handleMermaidClick}
                      />
                    )}
                  </>
                ) : (
                  <p className="pr-detail-empty">本文なし</p>
                ))}
            </div>

            <div className={mobileSectionClass("comments")}>
              {previewHeader("comments", `コメント (${data.comments.length})`)}
              <button
                type="button"
                className="pr-detail-accordion"
                onClick={() => {
                  const next = !commentsOpen;
                  setCommentsOpen(next);
                  try {
                    appStorage.setItem(`${storagePrefix}:commentsOpen`, String(next));
                  } catch {}
                }}
              >
                {commentsOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                コメント ({data.comments.length})
              </button>
              {isSectionContentShown(commentsOpen, mobilePreview, "comments") &&
                (data.comments.length > 0 ? (
                  <div ref={commentsRef} className="pr-detail-comments" onMouseUp={handleTextMouseUp}>
                    {data.comments.map((comment, i) => (
                      <div key={i} className="pr-comment">
                        <div className="pr-comment-header">
                          <span className="pr-comment-author">{comment.author.login}</span>
                          <span className="pr-comment-date">{new Date(comment.createdAt).toLocaleString("ja-JP")}</span>
                        </div>
                        <div
                          className="pr-comment-body markdown-body"
                          dangerouslySetInnerHTML={{
                            __html: embedAttachmentMedia(proxyImageUrls(renderMarkdown(comment.body))),
                          }}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="pr-detail-empty">コメントなし</p>
                ))}
            </div>

            {/* スマホではレビュー記録を出さない */}
            <div className="pr-detail-section hide-on-mobile">
              <button
                type="button"
                className="pr-detail-accordion"
                onClick={() => {
                  const next = !activityOpen;
                  setActivityOpen(next);
                  try {
                    appStorage.setItem(`${storagePrefix}:activityOpen`, String(next));
                  } catch {}
                }}
              >
                {activityOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                レビュー記録
              </button>
              {activityOpen && <ReviewActivityLog log={activityLog} />}
            </div>
          </>
        )}
      </div>

      {mermaidModal && (
        <div className="mermaid-modal-overlay" onClick={() => setMermaidModal(null)}>
          <div
            className="mermaid-modal-content"
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => {
              if (!e.ctrlKey) {
                return;
              }
              e.preventDefault();
              setModalScale((s) => Math.max(0.2, Math.min(5, s + (e.deltaY > 0 ? -0.1 : 0.1))));
            }}
            style={{ transform: `scale(${modalScale})` }}
            dangerouslySetInnerHTML={{ __html: mermaidModal }}
          />
          <button type="button" className="mermaid-modal-close" onClick={() => setMermaidModal(null)}>
            &times;
          </button>
        </div>
      )}

      {floatingBtn && (
        <button
          type="button"
          className="quote-floating-btn"
          style={{ position: "fixed", left: floatingBtn.x, top: floatingBtn.y, transform: "translate(-50%, -100%)" }}
          onClick={handleQuote}
        >
          <MessageSquareQuote size={14} />
          引用して質問
        </button>
      )}

      {pane.left && pane.right && <div className="split-resizer" onMouseDown={handleResizeStart} />}

      {hasChat && (
        <div className="right-pane">
          <div className="right-pane-tabs">
            <button
              type="button"
              className={`right-pane-tab${activeTab === "diff" ? " active" : ""}`}
              onClick={() => {
                setActiveTab("diff");
                recordActivity("right-tab", "diff");
              }}
            >
              Diff
            </button>
            <button
              type="button"
              className={`right-pane-tab${activeTab === "chat" ? " active" : ""}`}
              onClick={() => {
                setActiveTab("chat");
                recordActivity("right-tab", "chat");
              }}
            >
              Chat
            </button>
            <button
              type="button"
              className={`right-pane-tab${activeTab === "insight" ? " active" : ""}`}
              onClick={() => {
                setActiveTab("insight");
                recordActivity("right-tab", "insight");
              }}
            >
              Insight
            </button>
          </div>
          {activeTab === "chat" ? (
            <ChatPanel
              selectedFiles={selectedArray}
              quotedText={quotedText}
              quotedFromRewritten={quotedFromRewritten}
              repo={repo}
              prNumber={prNumber}
              prTitle={data?.title ?? ""}
              prBody={data?.body ?? ""}
              onClearSelection={clearSelection}
              onCloseChat={() => applyPane({ left: true, right: false })}
              onAsk={() => recordActivity("chat")}
            />
          ) : activeTab === "diff" ? (
            <DiffPanel
              repo={repo}
              prNumber={prNumber}
              prTitle={data?.title ?? ""}
              prBody={data?.body ?? ""}
              onFileHeaderClick={handleDiffFileHeaderClick}
              drawerSlot={active ? drawerDiffSlot : null}
            />
          ) : (
            <div className="insight-panel">
              {/* Change Surface と AST Analysis は Call Graph と内容が重なるため、ボタンだけ外して非表示にしている */}
              <div className="insight-sub-tabs">
                <button
                  type="button"
                  className={`insight-sub-tab${insightTab === "tests" ? " active" : ""}`}
                  onClick={() => setInsightTab("tests")}
                >
                  Tests
                </button>
                <button
                  type="button"
                  className={`insight-sub-tab${insightTab === "api" ? " active" : ""}`}
                  onClick={() => setInsightTab("api")}
                >
                  OpenAPI
                </button>
                <button
                  type="button"
                  className={`insight-sub-tab${insightTab === "godoc" ? " active" : ""}`}
                  onClick={() => setInsightTab("godoc")}
                >
                  godoc
                </button>
                <button
                  type="button"
                  className={`insight-sub-tab${insightTab === "callgraph" ? " active" : ""}`}
                  onClick={() => setInsightTab("callgraph")}
                >
                  Call Graph
                </button>
              </div>
              {insightTab === "surface" ? (
                <ChangeSurface files={data?.files ?? []} />
              ) : insightTab === "ast" ? (
                <AstAnalysis repo={repo} prNumber={prNumber} />
              ) : insightTab === "callgraph" ? (
                <CallGraph repo={repo} prNumber={prNumber} />
              ) : insightTab === "api" ? (
                <ApiPreview repo={repo} prNumber={prNumber} />
              ) : insightTab === "godoc" ? (
                <GoDocPreview repo={repo} prNumber={prNumber} />
              ) : (
                <TestsPreview repo={repo} prNumber={prNumber} />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
