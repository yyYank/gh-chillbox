// bot は github.com/{login}.png で画像を取れないので、名前で見分けて固定のアイコンにする
export function isBotLogin(login: string): boolean {
  return login === "github-actions" || login.endsWith("[bot]") || login.startsWith("app/");
}
