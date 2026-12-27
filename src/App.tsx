import { useState, useEffect, useCallback, useRef } from "react";
import {
  DndContext,
  closestCenter,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Bell, RotateCcw, Sun, Moon, ChevronUp, ChevronDown, Timer, Menu, ListFilter, Settings } from "lucide-react";
import { parsePrKey, prKey, type PR, type Filter, type PrRef } from "./types";
import { usePrOrder, useHiddenPrs } from "./useLocalData";
import { useNotifications } from "./feature/notifications/useNotifications";
import { ContextMenu } from "./feature/pull-requests/ContextMenu";
import { SortableRow } from "./feature/pull-requests/SortableRow";
import { NotificationDrawer } from "./feature/notifications/NotificationDrawer";
import { PrDetail } from "./feature/pr-detail/PrDetail";
import { PrTabBar } from "./feature/pr-detail/PrTabBar";
import { broadcastChat } from "./feature/chat/chat-store";
import { addTab, closeTab, closeTabs, fetchClosedPrs, loadTabKeys, moveTab } from "./feature/pr-detail/pr-tabs";
import "./App.css";
import headerIcon from "./assets/icon.png";
import headerIconDark from "./assets/icon-dark.png";
import headerLogo from "./assets/logo.png";
import headerLogoDark from "./assets/logo-dark.png";
import { setMemo, parseMemos, memoStorageKey, type PrMemos } from "./feature/pull-requests/pr-memo";
import { MemoCell } from "./feature/pull-requests/MemoCell";
import { AuthorAvatar } from "./feature/pull-requests/AuthorAvatar";
import { openPrDetailInNewTab, prDetailUrl, prRefFromSearch } from "./feature/pull-requests/open-pr-detail";
import { fetchAllRepos, loadRepos, toggleRepo } from "./feature/pull-requests/multi-repo";
import { appStorage } from "./app-storage";

// 1件だけ保存していた古いキー。複数のリポジトリを保持する REPOS_STORAGE_KEY へ読み替える
const REPO_STORAGE_KEY = "gh-chillbox:repo";
const REPOS_STORAGE_KEY = "gh-chillbox:repos";
const REPO_HISTORY_KEY = "gh-chillbox:repo-history";
const THEME_STORAGE_KEY = "gh-chillbox:theme";
const HEADER_COLLAPSED_KEY = "gh-chillbox:header-collapsed";
const PR_TABS_KEY = "gh-chillbox:pr-tabs";

type Theme = "light" | "dark";

function getInitialTheme(): Theme {
  try {
    const stored = appStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark") {
      return stored;
    }
  } catch {}
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function loadSelectedRepos(): string[] {
  try {
    return loadRepos(appStorage.getItem(REPOS_STORAGE_KEY), appStorage.getItem(REPO_STORAGE_KEY));
  } catch {
    return [];
  }
}

// 古いタブはリポジトリ単位のキーに番号だけで保存していた
function legacyPrTabsStorageKey(repo: string): string {
  return `gh-chillbox:${repo}:pr-tabs`;
}

function loadPrTabs(repo: string): string[] {
  try {
    return loadTabKeys(appStorage.getItem(PR_TABS_KEY), appStorage.getItem(legacyPrTabsStorageKey(repo)), repo);
  } catch {
    return [];
  }
}

function selectedPrFromLocation(currentRepo: string): PrRef | null {
  return location.pathname === "/pr-detail" ? prRefFromSearch(location.search, currentRepo) : null;
}

function loadHeaderCollapsed(): boolean {
  try {
    return appStorage.getItem(HEADER_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

function loadRepoHistory(): string[] {
  try {
    const raw = appStorage.getItem(REPO_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveRepoHistory(history: string[]) {
  try {
    appStorage.setItem(REPO_HISTORY_KEY, JSON.stringify(history));
  } catch {}
}

// タブの PR をリポジトリごとの番号にまとめる(リポジトリ単位の API を呼ぶため)
function groupByRepo(refs: PrRef[]): [string, number[]][] {
  const groups = new Map<string, number[]>();
  for (const ref of refs) {
    groups.set(ref.repo, [...(groups.get(ref.repo) ?? []), ref.number]);
  }
  return [...groups.entries()];
}

export function App() {
  const [prs, setPrs] = useState<PR[]>([]);
  const [filter, setFilter] = useState<Filter>("reviewer-me");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 表示対象のリポジトリ。リポジトリを1つ前提にした古い URL・データは、1件目のリポジトリのものとして扱う
  const [repos, setRepos] = useState<string[]>(loadSelectedRepos);
  const repo = repos[0] ?? "";
  const [repoHistory, setRepoHistory] = useState<string[]>(loadRepoHistory);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [repoInput, setRepoInput] = useState("");
  const repoBarRef = useRef<HTMLFormElement>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    pr: PrRef;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [headerPaneSlot, setHeaderPaneSlot] = useState<HTMLDivElement | null>(null);
  const [drawerDiffSlot, setDrawerDiffSlot] = useState<HTMLDivElement | null>(null);
  const [drawerDetailSlot, setDrawerDetailSlot] = useState<HTMLDivElement | null>(null);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [prTitle, setPrTitle] = useState<string | null>(null);
  const [headerCollapsed, setHeaderCollapsed] = useState(loadHeaderCollapsed);
  const [selectedPr, setSelectedPr] = useState<PrRef | null>(() =>
    selectedPrFromLocation(loadSelectedRepos()[0] ?? ""),
  );
  const selectedKey = selectedPr === null ? null : prKey(selectedPr);
  // 戻る・進むで repo の無い古い URL に戻ったときも、今のリポジトリの PR として開く
  const repoRef = useRef(repo);
  repoRef.current = repo;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      appStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    try {
      appStorage.setItem(HEADER_COLLAPSED_KEY, String(headerCollapsed));
    } catch {}
  }, [headerCollapsed]);

  // たたむのは PR 詳細の画面だけ。一覧の画面ではリポジトリ選択を常に出す
  const headerRowsHidden = headerCollapsed && selectedPr !== null;

  const navigateToPr = useCallback((ref: PrRef) => {
    setSelectedPr(ref);
    history.pushState({ pr: prKey(ref) }, "", prDetailUrl(ref));
  }, []);

  const navigateToTab = useCallback(
    (tabKey: string) => {
      const ref = parsePrKey(tabKey);
      if (ref) {
        navigateToPr(ref);
      }
    },
    [navigateToPr],
  );

  const navigateToList = useCallback(() => {
    setSelectedPr(null);
    history.pushState(null, "", "/");
  }, []);

  useEffect(() => {
    const onPopState = () => setSelectedPr(selectedPrFromLocation(repoRef.current.trim()));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (repoBarRef.current && !repoBarRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const { order, reorder, getRank } = usePrOrder(repos);
  const { hide, unhide, isHidden, hiddenSet } = useHiddenPrs(repos);
  const { active, dismissed, unreadCount, fetchNotifications, dismiss, dismissClosed, markRead, readIds } =
    useNotifications(repos);

  // マウスはつまみのドラッグ、タッチは行の長押しで並べ替える
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );

  const apiMode = filter === "reviewer-me" || filter === "closed" ? filter : "open";

  const reposKey = repos.map((r) => r.trim()).join(",");

  // リポジトリごとに /api/prs を呼んでまとめる。1つが失敗しても他のリポジトリの PR は出す
  const fetchPrs = useCallback(async () => {
    const targets = reposKey ? reposKey.split(",").filter(Boolean) : [];
    if (targets.length === 0) {
      setPrs([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { items, errors } = await fetchAllRepos(targets, async (target) => {
        const params = new URLSearchParams();
        params.set("repo", target);
        if (apiMode === "reviewer-me") {
          params.set("reviewer", "@me");
        }
        if (apiMode === "closed") {
          params.set("state", "closed");
        }
        const res = await fetch(`/api/prs?${params}`);
        if (!res.ok) {
          throw new Error(`API error: ${res.status}`);
        }
        const data = await res.json();
        if (data.error) {
          throw new Error(data.error);
        }
        return data as PR[];
      });
      setPrs(items);
      setError(errors.length > 0 ? errors.join(" / ") : null);
      const succeeded = targets.filter((t) => !errors.some((e) => e.startsWith(`${t}: `)));
      if (succeeded.length > 0) {
        setRepoHistory((prev) => {
          const next = [...succeeded, ...prev.filter((r) => !succeeded.includes(r))];
          saveRepoHistory(next);
          return next;
        });
      }
    } finally {
      setLoading(false);
    }
  }, [apiMode, reposKey]);

  useEffect(() => {
    fetchPrs();
    fetchNotifications();
  }, [fetchPrs, fetchNotifications]);

  useEffect(() => {
    try {
      appStorage.setItem(REPOS_STORAGE_KEY, JSON.stringify(reposKey ? reposKey.split(",") : []));
    } catch {
      // ignore
    }
  }, [reposKey]);

  // メモはリポジトリ単位で保存しているので、リポジトリごとに読む
  const [memosByRepo, setMemosByRepo] = useState<Record<string, PrMemos>>({});
  const memoOf = (ref: PrRef) => memosByRepo[ref.repo]?.[ref.number] ?? "";

  // タブはリポジトリをまたいで並べるので、PR の鍵(owner/repo#番号)で持つ
  const [prTabs, setPrTabs] = useState<string[]>(() => loadPrTabs(repo.trim()));
  // 一度表示したタブだけを裏で開いたままにする(保存済みタブを起動時に一斉に読み込まないため)
  const [mountedTabs, setMountedTabs] = useState<Set<string>>(new Set());
  const [tabTitles, setTabTitles] = useState<Record<string, string>>({});

  const updatePrTabs = useCallback((update: (prev: string[]) => string[]) => {
    setPrTabs((prev) => {
      const next = update(prev);
      try {
        appStorage.setItem(PR_TABS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    if (selectedKey === null) {
      return;
    }
    updatePrTabs((prev) => addTab(prev, selectedKey));
    setMountedTabs((prev) => (prev.has(selectedKey) ? prev : new Set(prev).add(selectedKey)));
  }, [selectedKey, updatePrTabs]);

  const visibleTabs = selectedKey === null ? prTabs : addTab(prTabs, selectedKey);
  const visibleTabRefs = visibleTabs.map(parsePrKey).filter((ref): ref is PrRef => ref !== null);

  const handleCloseTab = useCallback(
    (tabKey: string) => {
      const result = closeTab(visibleTabs, tabKey, selectedKey);
      updatePrTabs(() => result.tabs);
      setMountedTabs((prev) => {
        const next = new Set(prev);
        next.delete(tabKey);
        return next;
      });
      if (tabKey === selectedKey) {
        if (result.active === null) {
          navigateToList();
        } else {
          navigateToTab(result.active);
        }
      }
    },
    [visibleTabs, selectedKey, updatePrTabs, navigateToList, navigateToTab],
  );

  // close・merge 済みかはリポジトリごとに確かめる
  const handleFindClosedTabs = useCallback(async () => {
    const closed = await Promise.all(
      groupByRepo(visibleTabRefs).map(async ([r, numbers]) =>
        (await fetchClosedPrs(r, numbers)).map((number) => prKey({ repo: r, number })),
      ),
    );
    return closed.flat();
  }, [visibleTabRefs]);

  // 確認ダイアログを出している間にタブが変わっても、今開いているタブだけを閉じる
  const handleCloseTabs = useCallback(
    (closed: string[]) => {
      const result = closeTabs(visibleTabs, closed, selectedKey);
      updatePrTabs(() => result.tabs);
      setMountedTabs((prev) => new Set([...prev].filter((k) => !closed.includes(k))));
      if (selectedKey !== null && closed.includes(selectedKey)) {
        if (result.active === null) {
          navigateToList();
        } else {
          navigateToTab(result.active);
        }
      }
    },
    [visibleTabs, selectedKey, updatePrTabs, navigateToList, navigateToTab],
  );

  const handleBroadcast = useCallback(
    async (question: string, options: { skipWithHistory: boolean; skipApproved: boolean }) => {
      const results = await Promise.all(
        groupByRepo(visibleTabRefs).map(async ([r, numbers]) => {
          const { sent, skipped } = await broadcastChat(r, numbers, question, options);
          const toKeys = (ns: number[]) => ns.map((number) => prKey({ repo: r, number }));
          return { sent: toKeys(sent), skipped: toKeys(skipped) };
        }),
      );
      return { sent: results.flatMap((x) => x.sent), skipped: results.flatMap((x) => x.skipped) };
    },
    [visibleTabRefs],
  );

  const handleTabLoaded = useCallback((tabKey: string, title: string) => {
    setTabTitles((prev) => (prev[tabKey] === title ? prev : { ...prev, [tabKey]: title }));
  }, []);

  const handleTabReorder = useCallback(
    (from: string, to: string) => updatePrTabs((prev) => moveTab(prev, from, to)),
    [updatePrTabs],
  );

  // 一覧のリポジトリと、タブで開いている PR のリポジトリのメモを読む
  const memoReposKey = [...new Set([...(reposKey ? reposKey.split(",") : []), ...visibleTabRefs.map((r) => r.repo)])]
    .sort()
    .join(",");

  useEffect(() => {
    const next: Record<string, PrMemos> = {};
    for (const r of memoReposKey ? memoReposKey.split(",") : []) {
      try {
        next[r] = parseMemos(appStorage.getItem(memoStorageKey(r)));
      } catch {
        next[r] = {};
      }
    }
    setMemosByRepo(next);
  }, [memoReposKey]);

  const tabMemos = Object.fromEntries(visibleTabRefs.map((ref) => [prKey(ref), memoOf(ref)]));

  const updateMemo = useCallback((ref: PrRef, text: string) => {
    setMemosByRepo((prev) => {
      const next = setMemo(prev[ref.repo] ?? {}, ref.number, text);
      try {
        appStorage.setItem(memoStorageKey(ref.repo), JSON.stringify(next));
      } catch {
        // ignore
      }
      return { ...prev, [ref.repo]: next };
    });
  }, []);

  // プルダウンの入力欄で確定したリポジトリは、履歴に足して表示対象に加える
  const handleRepoSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const added = repoInput.trim();
    if (!added) {
      fetchPrs();
      return;
    }
    setRepos((prev) => (prev.includes(added) ? prev : [...prev, added]));
    setRepoHistory((prev) => {
      const next = [added, ...prev.filter((r) => r !== added)];
      saveRepoHistory(next);
      return next;
    });
    setRepoInput("");
  };

  // リポジトリが複数あるときだけ、一覧の行・タブ・通知にリポジトリ名を出す
  const showRepo = repos.length > 1 || new Set(visibleTabRefs.map((r) => r.repo)).size > 1;

  const visiblePrs = prs.filter((pr) => !isHidden(prKey(pr)));
  const hiddenPrs = prs.filter((pr) => isHidden(prKey(pr)));
  // 非表示の件数は、表示対象のリポジトリの分だけを数える
  const hiddenCount = [...hiddenSet].filter((k) => repos.includes(parsePrKey(k)?.repo ?? "")).length;

  // 複数のリポジトリの PR を1つの一覧に混ぜ、リポジトリをまたいで優先度を付ける
  const sortedPrs = [...visiblePrs].sort((a, b) => {
    const aIdx = order.indexOf(prKey(a));
    const bIdx = order.indexOf(prKey(b));
    if (aIdx !== -1 && bIdx !== -1) {
      return aIdx - bIdx;
    }
    if (aIdx !== -1) {
      return -1;
    }
    if (bIdx !== -1) {
      return 1;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.number - a.number;
  });

  const groupedByAuthor = (() => {
    if (filter !== "group-by-author") {
      return [];
    }
    const groups = new Map<string, PR[]>();
    for (const pr of sortedPrs) {
      const author = pr.author.login;
      let group = groups.get(author);
      if (!group) {
        group = [];
        groups.set(author, group);
      }
      group.push(pr);
    }
    return [...groups.entries()];
  })();

  const handleDragEnd = (event: DragEndEvent) => {
    const { active: dragActive, over } = event;
    if (!over || dragActive.id === over.id) {
      return;
    }

    if (filter === "group-by-author") {
      const activePr = sortedPrs.find((pr) => prKey(pr) === dragActive.id);
      const overPr = sortedPrs.find((pr) => prKey(pr) === over.id);
      if (!activePr || !overPr || activePr.author.login !== overPr.author.login) {
        return;
      }

      const groupIds = sortedPrs.filter((pr) => pr.author.login === activePr.author.login).map(prKey);
      const oldIndex = groupIds.indexOf(dragActive.id as string);
      const newIndex = groupIds.indexOf(over.id as string);
      if (oldIndex === -1 || newIndex === -1) {
        return;
      }

      const newGroupIds = [...groupIds];
      newGroupIds.splice(oldIndex, 1);
      newGroupIds.splice(newIndex, 0, dragActive.id as string);

      const fullIds = sortedPrs.map(prKey);
      const groupIdSet = new Set(groupIds);
      let gi = 0;
      const result = fullIds.map((id) => (groupIdSet.has(id) ? newGroupIds[gi++] : id));
      reorder(result);
    } else {
      const currentIds = sortedPrs.map(prKey);
      const oldIndex = currentIds.indexOf(dragActive.id as string);
      const newIndex = currentIds.indexOf(over.id as string);
      if (oldIndex === -1 || newIndex === -1) {
        return;
      }

      const newIds = [...currentIds];
      newIds.splice(oldIndex, 1);
      newIds.splice(newIndex, 0, dragActive.id as string);
      reorder(newIds);
    }
  };

  const reviewers = (pr: PR) => pr.reviewRequests.map((r) => r.login).join(", ") || "—";

  const confirmHide = (ref: PrRef) => {
    if (window.confirm(`#${ref.number} を非表示にしますか？`)) {
      hide(prKey(ref));
    }
  };

  const selectFilter = (next: Filter) => {
    setFilter(next);
    setFilterDrawerOpen(false);
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const settingsDrawerItems = (
    <>
      <h2 className="filter-drawer-title">
        <Settings size={16} />
        設定
      </h2>
      <a className="filter-btn filter-drawer-only" href="/overview">
        レビュー時間
      </a>
      <a className="filter-btn filter-drawer-only" href="/settings">
        通知設定
      </a>
      <a className="filter-btn filter-drawer-only" href="/chat-settings">
        チャット設定
      </a>
      <button
        type="button"
        className="filter-btn filter-drawer-only"
        onClick={() => setTheme(theme === "light" ? "dark" : "light")}
      >
        {theme === "light" ? "ダークモード" : "ライトモード"}
      </button>
    </>
  );

  return (
    <div className="app">
      <header className="header sticky-header">
        <h1>
          {/* モバイルではフィルタや設定をサイドドロワーに収め、ここから開く */}
          <button
            type="button"
            className="filter-menu-btn"
            onClick={() => setFilterDrawerOpen(true)}
            aria-label={selectedPr === null ? "フィルタを開く" : "メニューを開く"}
          >
            <Menu size={20} />
          </button>
          <img src={headerLogo} alt="ChillBox" height={24} className="header-logo header-logo-light" />
          <img src={headerLogoDark} alt="ChillBox" height={24} className="header-logo header-logo-dark" />
          <img src={headerIcon} alt="" width={28} height={28} className="header-icon header-icon-light" />
          <img src={headerIconDark} alt="" width={28} height={28} className="header-icon header-icon-dark" />
        </h1>
        {/* モバイルでは表示しない（PR詳細本文にタイトルがあるため） */}
        {prTitle && selectedPr !== null && (
          <span className="header-pr-title">
            {prTitle.replace(/ #\d+$/, "")}{" "}
            <a
              href={`https://github.com/${selectedPr.repo}/pull/${selectedPr.number}/changes`}
              target="_blank"
              rel="noopener noreferrer"
            >
              #{selectedPr.number}
            </a>
          </span>
        )}
        <div className="header-actions">
          {/* PR詳細のモバイル表示では、ここにペイン切替が入る */}
          {selectedPr !== null && <div className="header-pane-slot" ref={setHeaderPaneSlot} />}
          {/* モバイル表示ではサイドドロワーへ移す */}
          <a className="theme-toggle in-filter-drawer" href="/overview" title="レビュー時間">
            <Timer size={18} />
          </a>
          <button
            type="button"
            className="theme-toggle in-filter-drawer"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          >
            {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <button type="button" className="notification-bell" onClick={() => setDrawerOpen(true)}>
            <Bell size={18} />
            {unreadCount > 0 && <span className="notification-badge">{unreadCount}</span>}
          </button>
          {/* PR詳細のモバイル表示では更新ボタンを出さない */}
          <button
            type="button"
            className={`refresh-btn${selectedPr !== null ? " hide-on-mobile" : ""}`}
            onClick={() => {
              fetchPrs();
              fetchNotifications();
            }}
            disabled={loading}
          >
            {loading ? "取得中…" : "更新"}
          </button>
          {selectedPr !== null && (
            <button
              type="button"
              className="theme-toggle"
              onClick={() => setHeaderCollapsed(!headerCollapsed)}
              aria-expanded={!headerCollapsed}
              title={headerCollapsed ? "ヘッダーを開く" : "ヘッダーをたたむ"}
            >
              {headerCollapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
            </button>
          )}
        </div>
      </header>

      <form className={`repo-bar${headerRowsHidden ? " collapsed" : ""}`} onSubmit={handleRepoSubmit} ref={repoBarRef}>
        <div className="repo-combo">
          <button
            type="button"
            className="repo-input repo-select"
            onClick={() => setDropdownOpen(!dropdownOpen)}
            aria-expanded={dropdownOpen}
            title={repos.join(", ")}
          >
            {repos.length > 0 ? repos.join(", ") : "リポジトリを選択"}
          </button>
          <button
            type="button"
            className="repo-dropdown-toggle"
            onClick={() => setDropdownOpen(!dropdownOpen)}
            aria-label="リポジトリを選ぶ"
          >
            ▾
          </button>
          {dropdownOpen && (
            <ul className="repo-dropdown">
              <li className="repo-dropdown-item">
                <input
                  className="repo-dropdown-add"
                  type="text"
                  placeholder="owner/repo を追加（例: yyYank/gh-chillbox）"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                />
              </li>
              {repoHistory.map((r) => (
                <li key={r} className="repo-dropdown-item">
                  <label className="repo-dropdown-select">
                    <input
                      type="checkbox"
                      checked={repos.includes(r)}
                      onChange={() => setRepos((prev) => toggleRepo(prev, r))}
                    />
                    {r}
                  </label>
                  <button
                    type="button"
                    className="repo-dropdown-delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRepoHistory((prev) => {
                        const next = prev.filter((x) => x !== r);
                        saveRepoHistory(next);
                        return next;
                      });
                    }}
                    title="削除"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </form>

      {selectedPr !== null && visibleTabs.length > 1 && (
        <PrTabBar
          tabs={visibleTabs}
          active={selectedKey}
          titles={tabTitles}
          memos={tabMemos}
          showRepo={showRepo}
          onSelect={navigateToTab}
          onClose={handleCloseTab}
          onReorder={handleTabReorder}
          onBroadcast={handleBroadcast}
          onFindClosed={handleFindClosedTabs}
          onCloseTabs={handleCloseTabs}
        />
      )}
      {/* PC 表示では、どの画面でも設定だけをサイドドロワーに出す */}
      <div className={`pc-settings-drawer${filterDrawerOpen ? " pc-settings-drawer-open" : ""}`}>
        {settingsDrawerItems}
      </div>
      {/* PR詳細のモバイル表示では設定だけをサイドドロワーに出す */}
      {selectedPr !== null && (
        <>
          {filterDrawerOpen && (
            <div className="drawer-overlay" onClick={() => setFilterDrawerOpen(false)} role="presentation" />
          )}
          <div className={`filter-bar settings-drawer${filterDrawerOpen ? " filter-bar-open" : ""}`}>
            {/* スライド・本文・コメントを全画面で開くボタンが入る */}
            <div ref={setDrawerDetailSlot} />
            {/* Diff タブを開いているときは、ここに diff の絞り込み欄が入る */}
            <div ref={setDrawerDiffSlot} />
            {settingsDrawerItems}
          </div>
        </>
      )}
      {/* 開いたタブは一覧に戻っても裏で保持し、chat やスクロール位置を残す */}
      {visibleTabRefs
        .filter((ref) => mountedTabs.has(prKey(ref)) || prKey(ref) === selectedKey)
        .map((ref) => (
          <div key={prKey(ref)} hidden={prKey(ref) !== selectedKey}>
            <PrDetail
              repo={ref.repo}
              prNumber={ref.number}
              onBack={navigateToList}
              onTitleChange={setPrTitle}
              onLoaded={(title) => handleTabLoaded(prKey(ref), title)}
              toolbarHidden={headerRowsHidden}
              active={prKey(ref) === selectedKey}
              headerPaneSlot={headerPaneSlot}
              drawerDiffSlot={drawerDiffSlot}
              drawerDetailSlot={drawerDetailSlot}
              onCloseDrawer={() => setFilterDrawerOpen(false)}
            />
          </div>
        ))}
      {selectedPr === null && (
        <>
          {filterDrawerOpen && (
            <div className="drawer-overlay" onClick={() => setFilterDrawerOpen(false)} role="presentation" />
          )}
          <div className={`filter-bar${filterDrawerOpen ? " filter-bar-open" : ""}`}>
            <h2 className="filter-drawer-title">
              <ListFilter size={16} />
              PR絞り込み
            </h2>
            <button
              type="button"
              className={`filter-btn ${filter === "open" ? "active" : ""}`}
              onClick={() => selectFilter("open")}
            >
              Open PR
            </button>
            <button
              type="button"
              className={`filter-btn ${filter === "reviewer-me" ? "active" : ""}`}
              onClick={() => selectFilter("reviewer-me")}
            >
              Open PR &amp; Reviewer @me
            </button>
            <button
              type="button"
              className={`filter-btn ${filter === "closed" ? "active" : ""}`}
              onClick={() => selectFilter("closed")}
            >
              Closed PR
            </button>
            <button
              type="button"
              className={`filter-btn ${filter === "group-by-author" ? "active" : ""}`}
              onClick={() => selectFilter("group-by-author")}
            >
              Author別
            </button>
            {hiddenCount > 0 && (
              <button
                type="button"
                className={`filter-btn ${filter === "hidden" ? "active" : ""}`}
                onClick={() => selectFilter("hidden")}
              >
                非表示PR ({hiddenCount})
              </button>
            )}
            {settingsDrawerItems}
          </div>

          {error && <div className="error">{error}</div>}

          <div className="table-wrap">
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <table className="pr-table">
                <thead>
                  <tr>
                    {filter !== "hidden" && <th className="col-drag" />}
                    {filter !== "hidden" && <th className="col-rank">優先度</th>}
                    <th>PR</th>
                    <th>タイトル</th>
                    <th>Author</th>
                    <th>Reviewer</th>
                    <th>作成日時</th>
                    <th>更新日時</th>
                    <th>メモ</th>
                    {filter === "hidden" && <th />}
                    {filter !== "hidden" && <th className="col-hide" />}
                    {filter !== "hidden" && <th className="col-detail" />}
                  </tr>
                </thead>

                {filter === "hidden" ? (
                  <tbody>
                    {hiddenPrs.length === 0 && (
                      <tr>
                        <td colSpan={8} className="empty">
                          非表示のPRはありません
                        </td>
                      </tr>
                    )}
                    {hiddenPrs.map((pr) => (
                      <tr key={prKey(pr)}>
                        <td className="col-number">
                          <a href={pr.url} target="_blank" rel="noopener noreferrer">
                            #{pr.number}
                          </a>
                        </td>
                        <td className="col-title">
                          {showRepo && <span className="pr-repo-label">{pr.repo}</span>}
                          {pr.isDraft && <span className="draft-badge">Draft</span>}
                          {pr.title}
                        </td>
                        <td className="col-author">
                          <AuthorAvatar login={pr.author.login} />
                          {pr.author.login}
                        </td>
                        <td>{reviewers(pr)}</td>
                        <td className="col-date">{formatDate(pr.createdAt)}</td>
                        <td className="col-date">{formatDate(pr.updatedAt)}</td>
                        <MemoCell memo={memoOf(pr)} onChange={(text) => updateMemo(pr, text)} />
                        <td>
                          <button type="button" className="unhide-btn" onClick={() => unhide(prKey(pr))} title="再表示">
                            <RotateCcw size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                ) : filter === "group-by-author" ? (
                  groupedByAuthor.map(([author, groupPrs]) => (
                    <SortableContext key={author} items={groupPrs.map(prKey)} strategy={verticalListSortingStrategy}>
                      <tbody>
                        <tr className="group-header-row">
                          <td colSpan={11}>{author}</td>
                        </tr>
                        {groupPrs.map((pr, idx) => (
                          <SortableRow
                            key={prKey(pr)}
                            pr={pr}
                            rank={idx + 1}
                            reviewers={reviewers(pr)}
                            formatDate={formatDate}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setContextMenu({
                                x: e.clientX,
                                y: e.clientY,
                                pr,
                              });
                            }}
                            onDetail={openPrDetailInNewTab}
                            onHide={confirmHide}
                            memo={memoOf(pr)}
                            showRepo={showRepo}
                            onMemoChange={(text) => updateMemo(pr, text)}
                          />
                        ))}
                      </tbody>
                    </SortableContext>
                  ))
                ) : (
                  <SortableContext items={sortedPrs.map(prKey)} strategy={verticalListSortingStrategy}>
                    <tbody>
                      {sortedPrs.length === 0 && !loading && (
                        <tr>
                          <td colSpan={11} className="empty">
                            {reposKey ? "該当するPRがありません" : "リポジトリを入力してください"}
                          </td>
                        </tr>
                      )}
                      {sortedPrs.map((pr) => (
                        <SortableRow
                          key={prKey(pr)}
                          pr={pr}
                          rank={getRank(prKey(pr))}
                          reviewers={reviewers(pr)}
                          formatDate={formatDate}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setContextMenu({
                              x: e.clientX,
                              y: e.clientY,
                              pr,
                            });
                          }}
                          onDetail={openPrDetailInNewTab}
                          onHide={confirmHide}
                          memo={memoOf(pr)}
                          showRepo={showRepo}
                          onMemoChange={(text) => updateMemo(pr, text)}
                        />
                      ))}
                    </tbody>
                  </SortableContext>
                )}
              </table>
            </DndContext>
          </div>
        </>
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onHide={() => {
            confirmHide(contextMenu.pr);
            setContextMenu(null);
          }}
          onClose={() => setContextMenu(null)}
        />
      )}

      <NotificationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        active={active}
        dismissed={dismissed}
        readIds={readIds}
        onDismiss={dismiss}
        onDismissClosed={dismissClosed}
        onMarkRead={markRead}
        withRepo={repos.length > 1}
      />
    </div>
  );
}
