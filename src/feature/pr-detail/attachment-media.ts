import { renderMarkdown } from "../markdown/safe-html";

const GITHUB_IMAGE_HOSTS = [
  "https://user-images.githubusercontent.com/",
  "https://private-user-images.githubusercontent.com/",
  "https://github.com/user-attachments/assets/",
];

export function proxyImageUrls(html: string): string {
  return html.replace(/<img\s+([^>]*?)src="(https:\/\/[^"]+)"([^>]*?)>/g, (_match, before, src, after) => {
    if (GITHUB_IMAGE_HOSTS.some((h) => src.startsWith(h))) {
      return `<img ${before}src="/api/image-proxy?url=${encodeURIComponent(src)}"${after}>`;
    }
    return _match;
  });
}

// GitHub は mp3 や動画の添付を URL だけの行で書く。拡張子がないので種類は分からないが、
// <video> なら音声も動画も再生できるので、プロキシ経由のプレーヤーに置き換えてリンクも残す
const ATTACHMENT_LINK = /<a href="(https:\/\/github\.com\/user-attachments\/assets\/[0-9a-f-]+)">\1<\/a>/g;

export function embedAttachmentMedia(html: string): string {
  return html.replace(ATTACHMENT_LINK, (link, url: string) => {
    const src = `/api/image-proxy?url=${encodeURIComponent(url)}`;
    return `<video controls preload="metadata" class="pr-attachment-media" src="${src}"></video><br>${link}`;
  });
}

// GitHub のコメント本文を、画像や添付を表示できる HTML にする
export function renderGithubCommentHtml(body: string): string {
  return embedAttachmentMedia(proxyImageUrls(renderMarkdown(body)));
}
