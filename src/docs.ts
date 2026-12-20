export const AI_INSTALL_PROMPT = `日本の補助金・助成金（デジタル庁 Jグランツ）を検索できるよう、hojo MCP サーバーを接続してください。

- MCP Endpoint (Streamable HTTP / 認証不要 / 読み取り専用): https://hojo.2-38.com/mcp
- Skills over MCP (SEP-2640): skill://hojo-mcp/SKILL.md (https://hojo.2-38.com/skill.md)
- Discovery JSON: https://hojo.2-38.com/.well-known/mcp.json

接続後、必要に応じて https://hojo.2-38.com/skill.md（または skills/list・skills/get）を読み込み、search_subsidies / list_closing_soon / get_subsidy を使って最新公募情報を確認してください。`;

export function renderDocsHtml(): string {
  const escapedPrompt = AI_INSTALL_PROMPT.replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>hojo.2-38.com — 日本の補助金 API &amp; SEP-2640 MCP サーバー</title>
  <meta name="description" content="デジタル庁 Jグランツ公開補助金APIをAI向けに最適化したトークン効率重視のREST API &amp; SEP-2640対応 Streamable HTTP MCPサーバー" />
  <style>
    :root {
      color-scheme: light dark;
      --bg: #ffffff;
      --surface: #f6f8fa;
      --border: #d0d7de;
      --fg: #1f2328;
      --muted: #59636e;
      --accent: #0969da;
      --accent-soft: rgba(9, 105, 218, 0.1);
      --code-bg: #f0f3f6;
      --ok: #1a7f37;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0d1117;
        --surface: #161b22;
        --border: #30363d;
        --fg: #e6edf3;
        --muted: #8b949e;
        --accent: #58a6ff;
        --accent-soft: rgba(88, 166, 255, 0.14);
        --code-bg: #1c2128;
        --ok: #3fb950;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", Meiryo, sans-serif;
      background: var(--bg);
      color: var(--fg);
      line-height: 1.65;
    }
    main {
      max-width: 920px;
      margin: 0 auto;
      padding: 2.5rem 1.25rem 4rem;
    }
    header {
      border-bottom: 1px solid var(--border);
      padding-bottom: 1.5rem;
      margin-bottom: 2rem;
    }
    h1 {
      margin: 0 0 0.5rem;
      font-size: 1.9rem;
      letter-spacing: -0.02em;
    }
    .badges {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0.75rem 0 1rem;
    }
    .badge {
      display: inline-block;
      font-size: 0.8rem;
      padding: 0.2rem 0.6rem;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent);
      font-weight: 600;
    }
    .lead {
      color: var(--muted);
      margin: 0.5rem 0 0;
    }
    section {
      margin: 2rem 0;
    }
    h2 {
      font-size: 1.3rem;
      margin: 0 0 0.8rem;
      padding-bottom: 0.35rem;
      border-bottom: 1px solid var(--border);
    }
    h3 {
      font-size: 1.02rem;
      margin: 1.2rem 0 0.4rem;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1rem 1.2rem;
      margin: 0.8rem 0;
    }
    pre {
      background: var(--code-bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 0.9rem 1rem;
      overflow-x: auto;
      font-size: 0.86rem;
      line-height: 1.5;
      margin: 0.5rem 0 1rem;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.9em;
    }
    p code, li code, td code {
      background: var(--code-bg);
      padding: 0.12rem 0.35rem;
      border-radius: 4px;
    }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 0.8rem 0;
      font-size: 0.92rem;
    }
    th, td {
      border: 1px solid var(--border);
      padding: 0.55rem 0.7rem;
      text-align: left;
      vertical-align: top;
    }
    th { background: var(--surface); }
    .prompt-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    button.copy-btn {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--fg);
      border-radius: 6px;
      padding: 0.35rem 0.8rem;
      font-size: 0.84rem;
      cursor: pointer;
      font-weight: 600;
    }
    button.copy-btn:hover { border-color: var(--accent); color: var(--accent); }
    button.copy-btn.copied { border-color: var(--ok); color: var(--ok); }
    footer {
      margin-top: 3rem;
      padding-top: 1.25rem;
      border-top: 1px solid var(--border);
      color: var(--muted);
      font-size: 0.88rem;
    }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>hojo.2-38.com</h1>
      <div class="badges">
        <span class="badge">Streamable HTTP MCP</span>
        <span class="badge">SEP-2640 Skills over MCP</span>
        <span class="badge">Read-Only / 認証不要</span>
        <span class="badge">Base64 PDF 自動除外</span>
        <span class="badge">JST 締切＆残日数</span>
      </div>
      <p class="lead">
        デジタル庁 Jグランツ公開補助金API を AI エージェント向けに最適化した、トークン効率重視の Cloudflare Workers REST API ＆ 読み取り専用 MCP サーバーです。
      </p>
    </header>

    <section>
      <div class="prompt-header">
        <h2 style="border:0;margin:0;padding:0;">AIエージェントにそのまま貼る導入プロンプト</h2>
        <button class="copy-btn" type="button" id="copy-prompt">プロンプトをコピー</button>
      </div>
      <div class="card">
        <pre id="ai-prompt" style="margin:0;white-space:pre-wrap;">${escapedPrompt}</pre>
      </div>
    </section>

    <section>
      <h2>MCP サーバー接続コマンド</h2>
      <p>エンドポイント: <code>https://hojo.2-38.com/mcp</code>（Streamable HTTP / JSON-RPC 2.0 / 認証不要）</p>

      <h3>Claude Code</h3>
      <pre><code>claude mcp add --transport http hojo https://hojo.2-38.com/mcp</code></pre>

      <h3>OpenAI Codex CLI</h3>
      <pre><code>codex mcp add hojo --url https://hojo.2-38.com/mcp</code></pre>

      <h3>Gemini CLI</h3>
      <pre><code>gemini mcp add --transport http hojo https://hojo.2-38.com/mcp</code></pre>

      <h3>Orca / MCP クライアント設定（JSON）</h3>
      <pre><code>{
  "mcpServers": {
    "hojo": {
      "type": "http",
      "url": "https://hojo.2-38.com/mcp"
    }
  }
}</code></pre>

      <table>
        <thead>
          <tr><th>ツール名</th><th>役割（すべて readOnlyHint: true）</th></tr>
        </thead>
        <tbody>
          <tr><td><code>search_subsidies</code></td><td>キーワード・都道府県（省略形OK）・募集状況・用途・従業員数で検索し、コンパクト Markdown で返却</td></tr>
          <tr><td><code>get_subsidy</code></td><td>補助金 ID の詳細を取得（巨大 Base64 添付を完全除外しファイル名一覧のみ返却、HTML 整形＆文字数上限対応）</td></tr>
          <tr><td><code>list_closing_soon</code></td><td>募集中の補助金を申請締切（JST）が近い順に一覧表示し、残り日数を付与</td></tr>
        </tbody>
      </table>
    </section>

    <section>
      <h2>Skills over MCP (SEP-2640)</h2>
      <p>
        本サーバーは公式拡張 <code>io.modelcontextprotocol/skills</code>（SEP-2640）に対応しています。
        <code>initialize</code> 時にスキル拡張を宣言し、<code>server/discover</code>・<code>skills/list</code>・<code>skills/get</code>・<code>resources/list</code>・<code>resources/read</code> で SHA-256 ダイジェスト付きの <code>skill://hojo-mcp/SKILL.md</code> を配信します。
      </p>
      <ul>
        <li>スキル定義の直取得: <a href="/skill.md"><code>GET /skill.md</code></a>（<a href="/SKILL.md"><code>/SKILL.md</code></a>）</li>
        <li>Discovery JSON: <a href="/.well-known/mcp.json"><code>GET /.well-known/mcp.json</code></a></li>
        <li>CLI でスキル導入:</li>
      </ul>
      <pre><code>npx skills add kandotrun/hojo</code></pre>
    </section>

    <section>
      <h2>REST API（curl 例）</h2>
      <p>全エンドポイントで <code>?format=md</code> または <code>Accept: text/markdown</code> による AI 向け Markdown 出力に対応しています。</p>
      <pre><code># 広島県の募集中補助金を締切順で取得（JSON）
curl -s "https://hojo.2-38.com/v1/subsidies?area=広島&amp;sort=deadline&amp;limit=5"

# 締切間近の補助金を Markdown で取得
curl -s "https://hojo.2-38.com/v1/closing-soon?area=東京&amp;limit=5&amp;format=md"

# 補助金詳細を取得（.md で Markdown / Base64 添付除外済）
curl -s "https://hojo.2-38.com/v1/subsidies/a0WJ200000CDYCsMAP.md?maxChars=4000"

# ヘルスチェック / API ディレクトリ JSON
curl -s https://hojo.2-38.com/health
curl -s -H "Accept: application/json" https://hojo.2-38.com/</code></pre>
    </section>

    <footer>
      <p>
        データ出典: <a href="https://www.jgrants-portal.go.jp/" target="_blank" rel="noopener">デジタル庁 Jグランツ（jGrants）公開補助金API</a>
        ｜ ソースコード: <a href="https://github.com/kandotrun/hojo" target="_blank" rel="noopener">github.com/kandotrun/hojo</a>
      </p>
      <p>※ 最新かつ正確な募集要項・締切日時は必ず Jグランツ公式ページおよび公募要領でご確認ください。</p>
        <p>Feedback / 要望・不具合報告: <a href="https://kan.2-38.com/feedback" target="_blank" rel="noopener noreferrer">kan.2-38.com/feedback</a>（AI エージェントは <a href="https://kan.2-38.com/SKILL.md" target="_blank" rel="noopener noreferrer">SKILL.md</a> / <code>https://kan.2-38.com/mcp</code>）</p>
  </footer>
  </main>
  <script>
    const btn = document.getElementById("copy-prompt");
    const pre = document.getElementById("ai-prompt");
    if (btn && pre) {
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(pre.textContent || "");
          btn.textContent = "コピーしました";
          btn.classList.add("copied");
          setTimeout(() => {
            btn.textContent = "プロンプトをコピー";
            btn.classList.remove("copied");
          }, 2000);
        } catch {
          btn.textContent = "選択してコピーしてください";
        }
      });
    }
  </script>
</body>
</html>
`;
}
