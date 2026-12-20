import { buildTree, collectFilePaths, type TreeNode } from "../pr-detail/file-tree";

export type TreeContextRow =
  // 今のファイルまでの階層
  | { kind: "ancestor"; depth: number; name: string }
  // 今のファイル
  | { kind: "current"; depth: number; name: string }
  // 同じディレクトリにある他の差分ファイル
  | { kind: "sibling-file"; depth: number; name: string }
  // 隣のディレクトリと、その配下の差分ファイル数
  | { kind: "sibling-dir"; depth: number; name: string; fileCount: number }
  // まとめた残り
  | { kind: "more"; depth: number; count: number };

type Entry =
  | { kind: "dir"; name: string; node: TreeNode; order: number }
  | { kind: "file"; name: string; order: number };

// 1つの階層にあるディレクトリとファイルを、diff の表示順(配下で最初に出てくる位置)に並べる
function entriesOf(node: TreeNode, indexOf: Map<string, number>): Entry[] {
  const dirs: Entry[] = [...node.children.values()].map((child) => ({
    kind: "dir",
    name: child.name,
    node: child,
    order: Math.min(...collectFilePaths(child).map((p) => indexOf.get(p) ?? 0)),
  }));
  const files: Entry[] = node.files.map((f) => ({
    kind: "file",
    name: f.path.split("/").pop() ?? f.path,
    order: indexOf.get(f.path) ?? 0,
  }));
  return [...dirs, ...files].sort((a, b) => a.order - b.order);
}

// 差分の全ファイルと今のファイルから、今のファイルまでの階層と各階層の隣だけを行にする。
// 隣は1つの階層につき limit 件までにし、残りは more にまとめる
export function treeContextRows(paths: string[], currentPath: string, limit: number): TreeContextRow[] {
  const indexOf = new Map(paths.map((p, i) => [p, i]));
  const root = buildTree(paths.map((path) => ({ path, additions: 0, deletions: 0 })));
  const parts = currentPath.split("/");

  const rowsAt = (node: TreeNode, depth: number): TreeContextRow[] => {
    const onPath = parts[depth];
    const isLast = depth === parts.length - 1;
    const rows: TreeContextRow[] = [];
    let siblings = 0;
    let hidden = 0;
    for (const entry of entriesOf(node, indexOf)) {
      const isOnPath = entry.name === onPath && (entry.kind === "dir") !== isLast;
      if (isOnPath && entry.kind === "dir") {
        rows.push({ kind: "ancestor", depth, name: entry.name }, ...rowsAt(entry.node, depth + 1));
      } else if (isOnPath) {
        rows.push({ kind: "current", depth, name: entry.name });
      } else if (siblings >= limit) {
        hidden++;
      } else {
        siblings++;
        rows.push(
          entry.kind === "dir"
            ? { kind: "sibling-dir", depth, name: entry.name, fileCount: collectFilePaths(entry.node).length }
            : { kind: "sibling-file", depth, name: entry.name },
        );
      }
    }
    if (hidden > 0) {
      rows.push({ kind: "more", depth, count: hidden });
    }
    return rows;
  };

  return rowsAt(root, 0);
}
