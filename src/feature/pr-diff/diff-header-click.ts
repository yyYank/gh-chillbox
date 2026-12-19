// App.css のモバイル用 @media (max-width: 768px) と同じ境目
const MOBILE_MAX_WIDTH = 768;

export type HeaderClickAction = "toast" | "reveal";

// スマホ幅では上のファイル一覧へ飛ぶと見失うので、フルパスをトーストで見せるだけにする
export function headerClickAction(viewportWidth: number): HeaderClickAction {
  return viewportWidth <= MOBILE_MAX_WIDTH ? "toast" : "reveal";
}
