// スマホではスライド・本文・コメントをサイドドロワーから開き、画面いっぱいに表示する
export type MobilePreview = "slides" | "body" | "comments";

// 全画面表示はアコーディオンの開閉を書き換えないので、閉じたままでも中身を出す
export function isSectionContentShown(
  accordionOpen: boolean,
  preview: MobilePreview | null,
  section: MobilePreview,
): boolean {
  return accordionOpen || preview === section;
}
