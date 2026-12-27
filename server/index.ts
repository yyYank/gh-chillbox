import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { lintJa } from "./polish/textlint";
import { replaceAiWords } from "./polish/ai-words";
import { ensureClone, ensureRepo, ensureWorktree, fetchCommits, gitOutput } from "./git/repository-cache-handler";
import { chatSessionKey } from "./chat/chat-session";
import { isValidChatTarget } from "./chat/chat-target";
import { newNonce, untrustedBlock } from "./chat/untrusted";
import { chatSystemPrompt } from "./chat/chat-system-prompt";
import { claudeArgs, execWithStdin } from "./chat/claude-cli";
import { parseWords, removeWords, SCREENING_WORDS_KEY } from "./chat/prompt-screening";
import { fillPrInfo } from "./chat/chat-pr-info";
import { startDiffFetch } from "./chat/chat-diff";
import { targetFileParts } from "./chat/chat-target-file";
import { insightTargetParts, type InsightTarget } from "./chat/chat-insight-target";
import { isApproved } from "./approval/pr-approval";
import { type PrState, closedPrNumbers, parsePrState } from "./pr-state/pr-state";
import { UPLOAD_DIR, imagePromptParts, saveUploadedImage } from "./chat/chat-image";
import { prListArgs, withRepo } from "./pr-list/pr-list-args";
import { createKvStore } from "./store/kv-store";
import { activityKey, appendActivity, isActivityKind, parseActivities } from "./review-activity/review-activity";
import { latestCommentPath } from "./notifications/latest-comment";

const execFileAsync = promisify(execFile);

const app = new Hono().basePath("/api");

app.get("/health", (c) => c.json({ status: "ok" }));

app.get("/prs", async (c) => {
  const repo = c.req.query("repo");
  const args = prListArgs({
    repo,
    reviewer: c.req.query("reviewer"),
    state: c.req.query("state"),
  });

  try {
    const { stdout } = await execFileAsync("gh", args);
    const prs = JSON.parse(stdout);
    return c.json(repo ? withRepo(prs, repo) : prs);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.get("/notifications", async (c) => {
  const repo = c.req.query("repo");
  if (!repo) {
    return c.json({ error: "repo is required" }, 400);
  }

  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { stdout } = await execFileAsync("gh", ["api", `notifications?all=true&per_page=30&since=${since}`]);

    const raw = JSON.parse(stdout || "[]") as Array<{
      id: string;
      reason: string;
      updated_at: string;
      subject: {
        title: string;
        url: string;
        latest_comment_url: string | null;
        type: string;
      };
      repository: { full_name: string };
    }>;

    const filtered = raw.filter((n) => n.repository.full_name === repo && n.subject.type === "PullRequest");

    const results = await Promise.all(
      filtered.slice(0, 20).map(async (n) => {
        const prNumber = parseInt(n.subject.url.split("/").pop() ?? "", 10);
        let message = "";
        let actor = "";
        let url = `https://github.com/${repo}/pull/${prNumber}`;

        const commentPath = latestCommentPath(n.subject);
        if (commentPath) {
          try {
            const { stdout: cStdout } = await execFileAsync("gh", [
              "api",
              commentPath,
              "--jq",
              "{body: .body, login: .user.login, html_url: .html_url}",
            ]);
            const comment = JSON.parse(cStdout);
            message = comment.body || "";
            actor = comment.login || "";
            if (comment.html_url) {
              url = comment.html_url;
            }
          } catch {
            // ignore comment fetch errors
          }
        }

        let prState: PrState = "open";
        try {
          const { stdout: prStdout } = await execFileAsync("gh", [
            "pr",
            "view",
            String(prNumber),
            "--repo",
            repo,
            "--json",
            "state",
            "--jq",
            ".state",
          ]);
          prState = parsePrState(prStdout);
        } catch {
          /* default to open */
        }

        return {
          id: n.id,
          type: n.reason,
          prNumber,
          prTitle: n.subject.title,
          message,
          actor,
          createdAt: n.updated_at,
          url,
          prState,
        };
      }),
    );

    return c.json(results);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.get("/image-proxy", async (c) => {
  const url = c.req.query("url");
  if (!url) {
    return c.json({ error: "url is required" }, 400);
  }

  const allowed =
    url.startsWith("https://user-images.githubusercontent.com/") ||
    url.startsWith("https://private-user-images.githubusercontent.com/") ||
    url.startsWith("https://github.com/user-attachments/assets/");
  if (!allowed) {
    return c.json({ error: "url not allowed" }, 403);
  }

  try {
    const { stdout: token } = await execFileAsync("gh", ["auth", "token"]);
    const res = await fetch(url, {
      headers: { Authorization: `token ${token.trim()}` },
      redirect: "follow",
    });
    if (!res.ok) {
      return c.json({ error: `upstream ${res.status}` }, 502);
    }

    const contentType = res.headers.get("content-type") || "application/octet-stream";
    const buf = await res.arrayBuffer();
    return new Response(buf, {
      headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=3600" },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 502);
  }
});

app.get("/pr-detail", async (c) => {
  const repo = c.req.query("repo");
  const number = c.req.query("number");
  if (!repo || !number) {
    return c.json({ error: "repo and number are required" }, 400);
  }

  try {
    const { stdout } = await execFileAsync("gh", [
      "pr",
      "view",
      number,
      "--repo",
      repo,
      "--json",
      "number,title,body,files,comments",
    ]);
    const data = JSON.parse(stdout);
    return c.json(data);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.get("/pr-title", async (c) => {
  const repo = c.req.query("repo");
  const number = c.req.query("number");
  if (!repo || !number) {
    return c.json({ error: "repo and number are required" }, 400);
  }

  try {
    const { stdout } = await execFileAsync("gh", ["pr", "view", number, "--repo", repo, "--json", "title"]);
    return c.json(JSON.parse(stdout));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

// 自分のアカウント名はサーバーが動いている間変わらないので1回だけ取得する
let viewerLogin: Promise<string> | null = null;
function getViewerLogin(): Promise<string> {
  viewerLogin ??= execFileAsync("gh", ["api", "user", "--jq", ".login"]).then(
    ({ stdout }) => stdout.trim(),
    (e) => {
      viewerLogin = null;
      throw e;
    },
  );
  return viewerLogin;
}

app.get("/pr-approvals", async (c) => {
  const repo = c.req.query("repo");
  const numbers = (c.req.query("numbers") ?? "").split(",").filter((n) => /^\d+$/.test(n));
  if (!repo || numbers.length === 0) {
    return c.json({ error: "repo and numbers are required" }, 400);
  }

  try {
    const me = await getViewerLogin();
    const results = await Promise.all(
      numbers.map(async (number) => {
        const { stdout } = await execFileAsync("gh", [
          "pr",
          "view",
          number,
          "--repo",
          repo,
          "--json",
          "reviewDecision,latestReviews",
        ]);
        return isApproved(JSON.parse(stdout), me) ? Number(number) : null;
      }),
    );
    return c.json({ approved: results.filter((n): n is number => n !== null) });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

// 開いているタブのうち close / merge 済みの PR を、押されたときの状態で返す
app.get("/closed-prs", async (c) => {
  const repo = c.req.query("repo");
  const numbers = (c.req.query("numbers") ?? "")
    .split(",")
    .filter((n) => /^\d+$/.test(n))
    .map(Number);
  if (!repo || numbers.length === 0) {
    return c.json({ error: "repo and numbers are required" }, 400);
  }

  const closed = await closedPrNumbers(numbers, async (n) => {
    const { stdout } = await execFileAsync("gh", [
      "pr",
      "view",
      String(n),
      "--repo",
      repo,
      "--json",
      "state",
      "--jq",
      ".state",
    ]);
    return stdout;
  });
  return c.json({ closed });
});

function filterDiffByFiles(fullDiff: string, files: string[]): string {
  const fileSet = new Set(files);
  const sections = fullDiff.split(/(?=^diff --git )/m);
  return sections
    .filter((section) => {
      const match = section.match(/^diff --git a\/(.+?) b\/(.+)/);
      if (!match) {
        return false;
      }
      return fileSet.has(match[1]) || fileSet.has(match[2]);
    })
    .join("");
}

app.get("/pr-diff", async (c) => {
  const repo = c.req.query("repo");
  const number = c.req.query("number");
  const filesParam = c.req.query("files");
  if (!repo || !number) {
    return c.json({ error: "repo and number are required" }, 400);
  }

  try {
    const { stdout } = await execFileAsync("gh", ["pr", "diff", number, "--repo", repo]);
    const result = filesParam ? filterDiffByFiles(stdout, filesParam.split(",")) : stdout;
    return c.json({ diff: result, charCount: result.length });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.get("/pr-file-content", async (c) => {
  const repo = c.req.query("repo");
  const number = c.req.query("number");
  const path = c.req.query("path");
  if (!repo || !number || !path) {
    return c.json({ error: "repo, number and path are required" }, 400);
  }

  try {
    const { stdout } = await execFileAsync("gh", ["pr", "view", number, "--repo", repo, "--json", "headRefOid"]);
    const { headRefOid } = JSON.parse(stdout) as { headRefOid: string };
    const repoDir = await ensureRepo(repo, [headRefOid]);
    const content = await gitOutput(repoDir, ["show", `${headRefOid}:${path}`]);
    return c.json({ content });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

const chatSessions = new Map<string, string>();

type ChatBody = {
  repo: string;
  prNumber: number;
  files?: string[];
  quotedText?: string;
  question: string;
  prTitle: string;
  prBody: string;
  includeDiff?: boolean;
  quotedFromRewritten?: boolean;
  diffThread?: { key: string; path: string; start: string; end: string; code: string };
  insightTarget?: InsightTarget;
  imagePaths?: string[];
};

// 専用のスレッドを持つ質問の対象。どちらも無ければ PR 全体の Chat
function threadTarget({ diffThread, insightTarget }: ChatBody): { key: string; path?: string } | undefined {
  return diffThread ?? insightTarget;
}

async function fetchPrDiff(repo: string, prNumber: number): Promise<string> {
  const { stdout } = await execFileAsync("gh", ["pr", "diff", String(prNumber), "--repo", repo]);
  return stdout;
}

function startChatDiffFetch(body: ChatBody): Promise<string | null> {
  return startDiffFetch(body, () => fetchPrDiff(body.repo, body.prNumber));
}

async function buildContextParts(body: ChatBody, nonce: string, diff: Promise<string | null>): Promise<string[]> {
  const { files, quotedText, quotedFromRewritten, diffThread, insightTarget } = body;
  const parts: string[] = [];

  if (diffThread) {
    parts.push(
      `## 質問対象のdiff行（${diffThread.path} ${diffThread.start}〜${diffThread.end}、R=変更後の行番号 L=変更前の行番号）`,
      untrustedBlock("diff", diffThread.code, nonce),
    );
  } else if (insightTarget) {
    parts.push(...insightTargetParts(insightTarget, nonce));
  } else if (quotedText) {
    parts.push(
      quotedFromRewritten
        ? "## 引用テキスト（PR本文から選択・textlint適用後の書き換え文なので原文とは表現が異なります）"
        : "## 引用テキスト（PR本文から選択）",
      untrustedBlock("引用テキスト", quotedText, nonce),
    );
  } else if (files && files.length > 0) {
    const fileList = files.map((f) => `- ${f}`).join("\n");
    parts.push("## 質問対象の変更ファイル", untrustedBlock("変更ファイル", fileList, nonce));

    const stdout = await diff;
    if (stdout !== null) {
      const filtered = filterDiffByFiles(stdout, files);
      if (filtered) {
        parts.push("", "## 選択ファイルのdiff", untrustedBlock("diff", filtered, nonce));
      }
    }
  }

  const imageParts = imagePromptParts(UPLOAD_DIR, body.imagePaths ?? []);
  if (imageParts.length > 0) {
    parts.push("", ...imageParts);
  }

  return parts;
}

async function buildInitialPrompt(
  body: ChatBody,
  nonce: string,
  diff: Promise<string | null>,
  // diff 行や Insight の項目の質問のときの対象ファイル全文。取れなければ null
  targetFile: Promise<string | null> = Promise.resolve(null),
): Promise<string> {
  const { repo, prNumber, question, prTitle, prBody } = body;
  const targetPath = threadTarget(body)?.path;
  const fileParts = targetPath ? targetFileParts(targetPath, await targetFile, nonce) : [];
  const prUrl = `https://github.com/${repo}/pull/${prNumber}`;
  const parts = [
    `GitHub PR: ${prUrl}`,
    `リポジトリ: ${repo}  PR #${prNumber}`,
    "",
    "## PRタイトル",
    untrustedBlock("PRタイトル", prTitle, nonce),
    "",
    "## PR本文",
    untrustedBlock("PR本文", prBody || "(なし)", nonce),
    "",
    ...(await buildContextParts(body, nonce, diff)),
    "",
    ...(fileParts.length > 0 ? [...fileParts, ""] : []),
    "## 質問",
    question,
  ];
  return parts.join("\n");
}

async function buildFollowUpPrompt(body: ChatBody, nonce: string, diff: Promise<string | null>): Promise<string> {
  const { question } = body;
  const contextParts = await buildContextParts(body, nonce, diff);

  if (contextParts.length === 0) {
    return question;
  }

  const parts = [...contextParts, "", "## 質問", question];
  return parts.join("\n");
}

app.post("/chat/preview", async (c) => {
  const body = await c.req.json<ChatBody>();
  const { repo, prNumber, question } = body;
  if (!repo || !prNumber || !question) {
    return c.json({ error: "repo, prNumber, and question are required" }, 400);
  }
  if (!isValidChatTarget(repo, prNumber)) {
    return c.json({ error: "repo must be owner/name and prNumber must be a positive integer" }, 400);
  }

  const sessionKey = chatSessionKey({ repo, prNumber, threadKey: threadTarget(body)?.key });
  const hasSession = chatSessions.has(sessionKey);

  if (hasSession) {
    const prompt = await buildFollowUpPrompt(body, newNonce(), startChatDiffFetch(body));
    return c.json({ prompt, resumed: true });
  }

  const prompt = await buildInitialPrompt(body, newNonce(), startChatDiffFetch(body));
  return c.json({ prompt, resumed: false });
});

app.post("/chat/image", async (c) => {
  const form = await c.req.parseBody();
  const file = form.file;
  if (!(file instanceof File)) {
    return c.json({ error: "file is required" }, 400);
  }
  try {
    const saved = saveUploadedImage(UPLOAD_DIR, { type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) });
    return c.json({ path: saved });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 400);
  }
});

app.post("/chat", async (c) => {
  const body = await c.req.json<ChatBody>();

  const { repo, prNumber, question } = body;
  if (!repo || !prNumber || !question) {
    return c.json({ error: "repo, prNumber, and question are required" }, 400);
  }
  if (!isValidChatTarget(repo, prNumber)) {
    return c.json({ error: "repo must be owner/name and prNumber must be a positive integer" }, 400);
  }

  const sessionKey = chatSessionKey({ repo, prNumber, threadKey: threadTarget(body)?.key });
  const existingSessionId = chatSessions.get(sessionKey);

  const allowedTools =
    "WebSearch,WebFetch,Read,Grep,Glob,Bash(gh pr view *),Bash(gh pr diff *),Bash(gh issue view *),Bash(gh issue list *),Bash(gh api repos/*/commits/*),Bash(gh api repos/*/compare/*),Bash(gh search *)";

  try {
    // diff の取得は gh pr view の結果を使わないので、先に始めて並列に走らせる
    const diff = startChatDiffFetch(body);
    // clone は sha が要らないので gh pr view と並列に始める
    const clone = ensureClone(repo);
    // gh pr view が先に失敗しても、clone の失敗が未処理の reject でサーバーを落とさないようにする
    clone.catch(() => {});
    const { stdout: prJson } = await execFileAsync("gh", [
      "pr",
      "view",
      String(prNumber),
      "--repo",
      repo,
      "--json",
      "headRefOid,title,body",
    ]);
    const { headRefOid: sha, title, body: prBody } = JSON.parse(prJson);
    const filledBody: ChatBody = { ...body, ...fillPrInfo(body, { title, body: prBody }) };

    const nonce = newNonce();
    const args = claudeArgs({
      sessionId: existingSessionId,
      allowedTools,
      addDir: UPLOAD_DIR,
      systemPrompt: chatSystemPrompt(nonce),
    });

    const fetched = clone.then(async (repoDir) => {
      await fetchCommits(repoDir, [sha]);
      return repoDir;
    });
    // 後で await するまでに失敗しても、未処理の reject でサーバーを落とさないようにする
    fetched.catch(() => {});
    // diff 行や Insight の項目の最初の質問では対象ファイルを質問文に入れる。削除されたファイルなどで取れなければ入れずに続行する
    const targetPath = existingSessionId ? undefined : threadTarget(filledBody)?.path;
    const targetFile: Promise<string | null> = targetPath
      ? fetched.then((repoDir) => gitOutput(repoDir, ["show", `${sha}:${targetPath}`])).catch(() => null)
      : Promise.resolve(null);

    // 質問文づくり(diff 待ち)と worktree の切り替えは互いに使わないので並列に走らせる
    const [prompt, worktreeDir] = await Promise.all([
      existingSessionId
        ? buildFollowUpPrompt(filledBody, nonce, diff)
        : buildInitialPrompt(filledBody, nonce, diff, targetFile),
      fetched.then((repoDir) => ensureWorktree(repoDir, prNumber, sha)),
    ]);

    // claude はコードを読んでから答えるため時間がかかる。Node のサーバーは1リクエストを300秒で打ち切るので、
    // それより先に claude を止めてエラーを返せるよう 295 秒にしている
    // 顧客名などの登録語は、質問文だけでなく diff や PR 本文を含む全文から取り除く
    const words = parseWords((await store.all())[SCREENING_WORDS_KEY]);
    const { stdout } = await execWithStdin("claude", args, removeWords(prompt, words), {
      cwd: worktreeDir,
      timeout: 295000,
    });
    const parsed = JSON.parse(stdout);
    // どこで時間がかかっているかを見るための計測ログ。duration_ms は claude 全体、duration_api_ms は API 待ちの合計
    console.log(
      `[chat] claude -p done: resumed=${Boolean(existingSessionId)} duration_ms=${parsed.duration_ms} duration_api_ms=${parsed.duration_api_ms} num_turns=${parsed.num_turns}`,
    );
    if (!existingSessionId && parsed.session_id) {
      chatSessions.set(sessionKey, parsed.session_id);
    }
    return c.json({ answer: parsed.result ?? stdout.trim() });
  } catch (e) {
    console.error("[chat] claude -p failed:", e);
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.delete("/chat/session", async (c) => {
  const body = await c.req.json<{ repo: string; prNumber: number; threadKey?: string }>();
  const { repo, prNumber, threadKey } = body;
  if (!repo || !prNumber) {
    return c.json({ error: "repo and prNumber are required" }, 400);
  }
  const sessionKey = chatSessionKey({ repo, prNumber, threadKey });
  chatSessions.delete(sessionKey);
  return c.json({ ok: true });
});

app.post("/pr-body/humanize", async (c) => {
  const { body } = await c.req.json<{ repo: string; prNumber: number; body: string }>();
  if (!body?.trim()) {
    return c.json({ error: "body is required" }, 400);
  }

  try {
    const before = await lintJa(body);
    const { rewritten, replaced } = replaceAiWords(body, before);
    const after = await lintJa(rewritten);
    return c.json({ rewritten, before, after, replaced });
  } catch (e) {
    console.error("[humanize] failed:", e);
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.get("/ast-analysis", async (c) => {
  const repo = c.req.query("repo");
  const number = c.req.query("number");
  if (!repo || !number) {
    return c.json({ error: "repo and number are required" }, 400);
  }

  try {
    const { analyzepr } = await import("./ast/ast-analyzer");
    const result = await analyzepr(repo, parseInt(number, 10));
    return c.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.get("/openapi", async (c) => {
  const repo = c.req.query("repo");
  const number = c.req.query("number");
  const scope = c.req.query("scope") === "all" ? "all" : "changed";
  if (!repo || !number) {
    return c.json({ error: "repo and number are required" }, 400);
  }

  try {
    const { loadOpenApiSpecs } = await import("./openapi/openapi-collect");
    const files = await loadOpenApiSpecs(repo, parseInt(number, 10), scope);
    return c.json({ scope, files });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.get("/godoc", async (c) => {
  const repo = c.req.query("repo");
  const number = c.req.query("number");
  const scope = c.req.query("scope") === "all" ? "all" : "changed";
  if (!repo || !number) {
    return c.json({ error: "repo and number are required" }, 400);
  }

  try {
    const { loadGoDocs } = await import("./godoc/godoc-collect");
    const packages = await loadGoDocs(repo, parseInt(number, 10), scope);
    return c.json({ scope, packages });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.get("/test-cases", async (c) => {
  const repo = c.req.query("repo");
  const number = c.req.query("number");
  const scope = c.req.query("scope") === "all" ? "all" : "changed";
  if (!repo || !number) {
    return c.json({ error: "repo and number are required" }, 400);
  }

  try {
    const { loadTestCases } = await import("./test-cases/test-cases-collect");
    const files = await loadTestCases(repo, parseInt(number, 10), scope);
    return c.json({ scope, files });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.get("/pr-viewed", async (c) => {
  const repo = c.req.query("repo");
  const number = c.req.query("number");
  if (!repo || !number) {
    return c.json({ error: "repo and number are required" }, 400);
  }

  try {
    const { fetchViewedStates } = await import("./viewed/pr-viewed");
    return c.json(await fetchViewedStates(repo, parseInt(number, 10)));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

app.post("/pr-viewed", async (c) => {
  const { pullRequestId, path, viewed } = await c.req.json<{ pullRequestId: string; path: string; viewed: boolean }>();
  if (!pullRequestId || !path || typeof viewed !== "boolean") {
    return c.json({ error: "pullRequestId, path and viewed are required" }, 400);
  }

  try {
    const { setFileViewed } = await import("./viewed/pr-viewed");
    await setFileViewed(pullRequestId, path, viewed);
    return c.json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

const store = createKvStore(resolve(process.cwd(), ".cache/store.json"));

app.get("/store", async (c) => c.json(await store.all()));

// キーに repo 名の "/" が含まれるため、残りのパスをすべてキーとして受け取る
app.put("/store/:key{.+}", async (c) => {
  const { value } = await c.req.json<{ value: string }>();
  if (typeof value !== "string") {
    return c.json({ error: "value must be a string" }, 400);
  }
  await store.set(c.req.param("key"), value);
  return c.json({ ok: true });
});

app.delete("/store/:key{.+}", async (c) => {
  await store.remove(c.req.param("key"));
  return c.json({ ok: true });
});

// 操作ログは件数が増えるため、起動時に全件読み込まれる /store とは別のファイルに置く
const activityStore = createKvStore(resolve(process.cwd(), ".cache/review-activity.json"));

app.get("/review-activity", async (c) => {
  const repo = c.req.query("repo");
  const number = c.req.query("number");
  if (!repo || !number) {
    return c.json({ error: "repo and number are required" }, 400);
  }
  const all = await activityStore.all();
  return c.json(parseActivities(all[activityKey(repo, parseInt(number, 10))]));
});

app.get("/review-activity/all", async (c) => {
  const all = await activityStore.all();
  return c.json(Object.fromEntries(Object.entries(all).map(([key, raw]) => [key, parseActivities(raw)])));
});

// 複数のブラウザタブから同時に送られても欠けないよう、server 側で追記する。日時は server の時計で記録する
app.post("/review-activity", async (c) => {
  const { repo, number, kind, detail } = await c.req.json<{
    repo: string;
    number: number;
    kind: string;
    detail?: string;
  }>();
  if (!repo || typeof number !== "number" || !isActivityKind(kind)) {
    return c.json({ error: "repo, number and a valid kind are required" }, 400);
  }
  const activity = {
    at: new Date().toISOString(),
    kind,
    ...(typeof detail === "string" ? { detail } : {}),
  };
  await activityStore.update(activityKey(repo, number), (prev) => appendActivity(prev, activity));
  return c.json(activity);
});

serve({ fetch: app.fetch, port: 3001 }, (info) => {
  console.log(`Server running at http://localhost:${info.port}`);
});
