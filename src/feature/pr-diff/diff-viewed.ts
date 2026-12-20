export type ViewedState = "VIEWED" | "UNVIEWED" | "DISMISSED";

export type ViewedStates = Partial<Record<string, ViewedState>>;

export function countViewed(paths: string[], states: ViewedStates): { viewed: number; total: number } {
  const viewed = paths.filter((p) => states[p] === "VIEWED").length;
  return { viewed, total: paths.length };
}

// ディレクトリのパスごとに、配下（下の階層を含む）の差分ファイルの viewed の数と総数を返す
export function countViewedByDir(
  paths: string[],
  states: ViewedStates,
): Map<string, { viewed: number; total: number }> {
  const counts = new Map<string, { viewed: number; total: number }>();
  for (const path of paths) {
    const dirs = path.split("/").slice(0, -1);
    const viewed = states[path] === "VIEWED" ? 1 : 0;
    for (let i = 1; i <= dirs.length; i++) {
      const dir = dirs.slice(0, i).join("/");
      const c = counts.get(dir) ?? { viewed: 0, total: 0 };
      counts.set(dir, { viewed: c.viewed + viewed, total: c.total + 1 });
    }
  }
  return counts;
}

// 自分で開け閉めしたときの状態と、そのときに viewed だったか
export type FoldRecords = Record<string, { collapsed: boolean; viewed: boolean }>;

// GitHub は viewed を変えた時刻を返さないので、記録時の viewed と違えば GitHub 側で変えたとみなして合わせる
export function resolveCollapsed(records: FoldRecords, states: ViewedStates | null): Set<string> {
  const collapsed = new Set<string>();
  if (!states) {
    for (const [path, r] of Object.entries(records)) {
      if (r.collapsed) {
        collapsed.add(path);
      }
    }
    return collapsed;
  }
  for (const path of new Set([...Object.keys(records), ...Object.keys(states)])) {
    const viewed = states[path] === "VIEWED";
    const r = records[path];
    if (r && r.viewed === viewed ? r.collapsed : viewed) {
      collapsed.add(path);
    }
  }
  return collapsed;
}
