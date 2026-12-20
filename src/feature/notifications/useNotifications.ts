import { useState, useCallback } from "react";
import type { AppNotification } from "../../types";
import { appStorage } from "../../app-storage";
import { DISABLED_TYPES_KEY, filterVisibleNotifications } from "./notification-settings";
import { fetchAllRepos } from "../pull-requests/multi-repo";

const NOTIFICATIONS_KEY = "gh-chillbox:notifications";
const DISMISSED_KEY = "gh-chillbox:notifications-dismissed";
const READ_KEY = "gh-chillbox:notifications-read";

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = appStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  try {
    appStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or unavailable
  }
}

export function useNotifications(repos: string[]) {
  const reposKey = repos.join(",");
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    loadJson<AppNotification[]>(NOTIFICATIONS_KEY, []),
  );
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set(loadJson<string[]>(DISMISSED_KEY, [])));
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set(loadJson<string[]>(READ_KEY, [])));
  const [disabledTypes] = useState<Set<string>>(() => new Set(loadJson<string[]>(DISABLED_TYPES_KEY, [])));
  const [loading, setLoading] = useState(false);

  const fetchNotifications = useCallback(async () => {
    const targets = reposKey ? reposKey.split(",") : [];
    if (targets.length === 0) {
      return;
    }
    setLoading(true);
    try {
      // サーバーはリポジトリ1件ずつで絞り込むので、リポジトリごとに呼んでどのリポジトリの通知かを持たせる
      const { items } = await fetchAllRepos(targets, async (repo) => {
        const res = await fetch(`/api/notifications?${new URLSearchParams({ repo })}`);
        if (!res.ok) {
          throw new Error(`API error: ${res.status}`);
        }
        const data = await res.json();
        if (data.error) {
          throw new Error(data.error);
        }
        return (data as AppNotification[]).map((n) => ({ ...n, repo }));
      });

      setNotifications((prev) => {
        const existing = new Map(prev.map((n) => [n.id, n]));
        for (const n of items) {
          existing.set(n.id, n);
        }
        const merged = [...existing.values()].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
        saveJson(NOTIFICATIONS_KEY, merged);
        return merged;
      });
    } catch {
      // ignore fetch errors
    } finally {
      setLoading(false);
    }
  }, [reposKey]);

  const dismiss = useCallback((id: string) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveJson(DISMISSED_KEY, [...next]);
      return next;
    });
  }, []);

  const dismissClosed = useCallback(() => {
    const closedIds = notifications
      .filter((n) => !dismissedIds.has(n.id) && (n.prState === "closed" || n.prState === "merged"))
      .map((n) => n.id);
    if (closedIds.length === 0) {
      return;
    }
    setDismissedIds((prev) => {
      const next = new Set(prev);
      for (const id of closedIds) {
        next.add(id);
      }
      saveJson(DISMISSED_KEY, [...next]);
      return next;
    });
  }, [notifications, dismissedIds]);

  const markRead = useCallback((id: string) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveJson(READ_KEY, [...next]);
      return next;
    });
  }, []);

  // 設定でオフにした種類は通知欄に出さず、未読数にも数えない
  const visible = filterVisibleNotifications(notifications, disabledTypes);
  const active = visible.filter((n) => !dismissedIds.has(n.id));
  const dismissed = visible.filter((n) => dismissedIds.has(n.id));
  const unreadCount = active.filter((n) => !readIds.has(n.id)).length;

  return {
    active,
    dismissed,
    unreadCount,
    fetchNotifications,
    dismiss,
    dismissClosed,
    markRead,
    readIds,
    loading,
  };
}
