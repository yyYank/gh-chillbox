export type PathSegment = {
  name: string;
  // 直前のファイルと共通する階層なら true
  shared: boolean;
};

export type PathStructure = {
  dirs: PathSegment[];
  fileName: string;
  // 直上のディレクトリのパス。リポジトリ直下なら null
  dirPath: string | null;
};

// パスを階層に分け、直前のファイルと先頭から共通する階層に印を付ける
export function pathStructure(path: string, prevPath: string | null): PathStructure {
  const parts = path.split("/");
  const fileName = parts.pop() ?? path;
  const prevDirs = prevPath === null ? [] : prevPath.split("/").slice(0, -1);
  let sharing = true;
  const dirs = parts.map((name, i) => {
    sharing = sharing && prevDirs[i] === name;
    return { name, shared: sharing };
  });
  return { dirs, fileName, dirPath: parts.length > 0 ? parts.join("/") : null };
}
