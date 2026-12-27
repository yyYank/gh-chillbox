// 設定画面で保存する登録語のキー。値は1行に1語
export const SCREENING_WORDS_KEY = "chat-screening-words";

export function parseWords(value: string | undefined): string[] {
  if (value === undefined) {
    return [];
  }
  return value
    .split("\n")
    .map((line) => line.replace(/\r$/, ""))
    .filter((line) => line.trim() !== "");
}

// 顧客名などの登録語を claude に送る前に取り除く。正規表現は使わず文字どおりに一致させる
export function removeWords(text: string, words: string[]): string {
  // 同じ位置で複数一致したときに長い語を優先するため、長い順に並べる
  const sorted = words.filter((w) => w !== "").sort((a, b) => b.length - a.length);
  if (sorted.length === 0) {
    return text;
  }
  let out = "";
  let i = 0;
  while (i < text.length) {
    const hit = sorted.find((w) => text.startsWith(w, i));
    if (hit) {
      i += hit.length;
      continue;
    }
    out += text[i];
    i++;
  }
  return out;
}
