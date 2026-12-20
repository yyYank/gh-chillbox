// App.css のモバイル用 @media (max-width: 768px) と同じ境目
const MOBILE_MAX_WIDTH = 768;

export type HeaderClickAction = "toast" | "menu";

// スマホ幅では上のファイル一覧へ飛ぶと見失うので、階層のトーストを出すだけにする。
// PC 幅では、ファイル一覧（チャット）へ移動するか、階層のトーストを見るかを選ばせる
export function headerClickAction(viewportWidth: number): HeaderClickAction {
  return viewportWidth <= MOBILE_MAX_WIDTH ? "toast" : "menu";
}

export type PathToast = { path: string; id: number };

// トーストは時間では消さない。同じ見出しをもう一度押すと消し、別の見出しを押すとそのファイルに切り替える
export function togglePathToast(prev: PathToast | null, path: string): PathToast | null {
  if (prev?.path === path) {
    return null;
  }
  return { path, id: (prev?.id ?? 0) + 1 };
}
