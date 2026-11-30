import { Fragment, useEffect, useState } from "react";
import { appStorage } from "../../app-storage";
import { ActivityHistory } from "../review-activity/ActivityHistory";
import type { Activity } from "../review-activity/review-activity";
import { formatDuration } from "../review-activity/review-activity";
import { type OverviewRow, summarizeOverview } from "./overview";
import { copyText, downloadText, toMarkdown, toTsv } from "./overview-export";

function applyStoredTheme() {
  const stored = appStorage.getItem("gh-chillbox:theme");
  const theme =
    stored === "light" || stored === "dark"
      ? stored
      : window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  document.documentElement.setAttribute("data-theme", theme);
}

const rowKey = (r: OverviewRow) => `${r.repo}:${r.number}`;

export function Overview() {
  const [rows, setRows] = useState<OverviewRow[] | null>(null);
  const [logs, setLogs] = useState<Record<string, Activity[]>>({});
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [titles, setTitles] = useState<Record<string, string | null>>({});
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const handleCopyMarkdown = () => {
    if (!rows) {
      return;
    }
    copyText(toMarkdown(rows, titles))
      .then(() => setCopyStatus("コピーしました"))
      .catch(() => setCopyStatus("コピーに失敗しました"))
      .finally(() => setTimeout(() => setCopyStatus(null), 2000));
  };

  const handleDownloadTsv = () => {
    if (!rows) {
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    downloadText(`review-time-${date}.tsv`, toTsv(rows, titles), "text/tab-separated-values;charset=utf-8");
  };

  useEffect(() => {
    applyStoredTheme();
    document.title = "レビュー時間 - ChillBox";
    fetch("/api/review-activity/all")
      .then((res) => {
        if (!res.ok) {
          throw new Error(`API error: ${res.status}`);
        }
        return res.json();
      })
      .then((all: Record<string, Activity[]>) => {
        setLogs(all);
        setRows(summarizeOverview(all));
      })
      .catch((e) => setError(e instanceof Error ? e.message : "取得に失敗しました"));
  }, []);

  useEffect(() => {
    if (!rows) {
      return;
    }
    let cancelled = false;
    for (const r of rows) {
      const params = new URLSearchParams({ repo: r.repo, number: String(r.number) });
      fetch(`/api/pr-title?${params}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((d: { title?: string } | null) => d?.title ?? null)
        .catch(() => null)
        .then((title) => {
          if (!cancelled) {
            setTitles((prev) => ({ ...prev, [rowKey(r)]: title }));
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [rows]);

  return (
    <div className="overview">
      <h2 className="overview-title">レビュー時間</h2>
      {error && <div className="error">{error}</div>}
      {!rows && !error && <p className="pr-detail-empty">読み込み中…</p>}
      {rows && (
        <table className="pr-table">
          <thead>
            <tr>
              <th>リポジトリ</th>
              <th>PR</th>
              <th>タイトル</th>
              <th>推定時間</th>
              <th>操作数</th>
              <th>最後の操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="empty" colSpan={6}>
                  記録なし
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const key = rowKey(r);
                return (
                  <Fragment key={key}>
                    <tr>
                      <td>{r.repo}</td>
                      <td>
                        <a
                          href={`https://github.com/${r.repo}/pull/${r.number}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          #{r.number}
                        </a>
                      </td>
                      <td>{key in titles ? (titles[key] ?? "-") : "取得中…"}</td>
                      <td>{formatDuration(r.estimateMs)}</td>
                      <td>
                        <button
                          type="button"
                          className="overview-count"
                          onClick={() => setOpenKey(openKey === key ? null : key)}
                          aria-expanded={openKey === key}
                        >
                          {r.count}
                        </button>
                      </td>
                      <td>{new Date(r.lastAt).toLocaleString("ja-JP")}</td>
                    </tr>
                    {openKey === key && (
                      <tr>
                        <td colSpan={6}>
                          <ActivityHistory log={logs[key] ?? []} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      )}
      <div className="overview-actions">
        {copyStatus && <span className="overview-copy-status">{copyStatus}</span>}
        <button type="button" className="refresh-btn" onClick={handleCopyMarkdown} disabled={!rows}>
          Markdownをコピー
        </button>
        <button type="button" className="refresh-btn" onClick={handleDownloadTsv} disabled={!rows}>
          TSVをダウンロード
        </button>
      </div>
    </div>
  );
}
