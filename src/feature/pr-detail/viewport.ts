import { useSyncExternalStore } from "react";

// App.css のモバイル用 @media (max-width: 768px) と同じ境目
export const MOBILE_MEDIA_QUERY = "(max-width: 768px)";

type MediaQueryListLike = {
  readonly matches: boolean;
  addEventListener(type: "change", listener: () => void): void;
  removeEventListener(type: "change", listener: () => void): void;
};
type MatchMedia = (query: string) => MediaQueryListLike;

export function isMobileViewport(matchMedia: MatchMedia): boolean {
  return matchMedia(MOBILE_MEDIA_QUERY).matches;
}

export function subscribeViewport(matchMedia: MatchMedia, onChange: () => void): () => void {
  const mql = matchMedia(MOBILE_MEDIA_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

// window から外して渡すと Illegal invocation になるので、包んで呼ぶ
const windowMatchMedia: MatchMedia = (query) => window.matchMedia(query);

// スマホ幅かどうかを返し、幅が境目をまたいだら描画し直す
export function useIsMobile(): boolean {
  return useSyncExternalStore(
    (onChange) => subscribeViewport(windowMatchMedia, onChange),
    () => isMobileViewport(windowMatchMedia),
  );
}
