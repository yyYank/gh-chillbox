// 行番号のクリックで選んでいる範囲。anchorIdx は最初にクリックした行で、範囲の起点になる
export type LineSelection = { path: string; anchorIdx: number; focusIdx: number };

export function clickLine(
  current: LineSelection | null,
  path: string,
  idx: number,
  shift: boolean,
): LineSelection | null {
  const inSameFile = current?.path === path;
  if (shift && current && inSameFile) {
    return { path, anchorIdx: current.anchorIdx, focusIdx: idx };
  }
  const isSingleLine = !!current && inSameFile && current.anchorIdx === current.focusIdx;
  if (!shift && current && isSingleLine) {
    // 同じ行をもう一度クリックしたら解除。別の行なら Shift なしでも始点〜終点の範囲にする
    return current.anchorIdx === idx ? null : { path, anchorIdx: current.anchorIdx, focusIdx: idx };
  }
  return { path, anchorIdx: idx, focusIdx: idx };
}

export function selectionRange(sel: LineSelection): [number, number] {
  return sel.anchorIdx <= sel.focusIdx ? [sel.anchorIdx, sel.focusIdx] : [sel.focusIdx, sel.anchorIdx];
}

export function isLineSelected(sel: LineSelection | null, path: string, idx: number): boolean {
  if (!sel || sel.path !== path) {
    return false;
  }
  const [lo, hi] = selectionRange(sel);
  return lo <= idx && idx <= hi;
}
