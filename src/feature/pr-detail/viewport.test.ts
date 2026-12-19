import { describe, it, expect, vi } from "vitest";
import { MOBILE_MEDIA_QUERY, isMobileViewport, subscribeViewport } from "./viewport";

// matchMedia の代わりに、幅の一致状態を外から切り替えられる偽物を作る
function fakeMatchMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  const mql = {
    get matches() {
      return matches;
    },
    addEventListener: (_: "change", cb: () => void) => listeners.add(cb),
    removeEventListener: (_: "change", cb: () => void) => listeners.delete(cb),
  };
  const matchMedia = vi.fn((_query: string) => mql);
  const change = (next: boolean) => {
    matches = next;
    for (const cb of listeners) {
      cb();
    }
  };
  return { matchMedia, change };
}

describe("isMobileViewport", () => {
  it("App.css のモバイル用 @media と同じ 768px 以下の条件で判定する", () => {
    expect(MOBILE_MEDIA_QUERY).toBe("(max-width: 768px)");
  });

  it("スマホ幅の条件に一致するときはスマホと判定する", () => {
    const { matchMedia } = fakeMatchMedia(true);
    expect(isMobileViewport(matchMedia)).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith(MOBILE_MEDIA_QUERY);
  });

  it("スマホ幅の条件に一致しないときは PC と判定する", () => {
    const { matchMedia } = fakeMatchMedia(false);
    expect(isMobileViewport(matchMedia)).toBe(false);
  });
});

describe("subscribeViewport", () => {
  it("幅が変わると購読者に知らせ、解除したあとは知らせない", () => {
    const { matchMedia, change } = fakeMatchMedia(false);
    const onChange = vi.fn();
    const unsubscribe = subscribeViewport(matchMedia, onChange);

    change(true);
    expect(onChange).toHaveBeenCalledTimes(1);

    unsubscribe();
    change(false);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
