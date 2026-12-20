# hojo (`hojo.2-38.com`)

デジタル庁 Jグランツ（jGrants）公開補助金API（`https://api.jgrants-portal.go.jp/exp`）を、AI エージェント向けにトークン効率重視で最適化した **Cloudflare Workers + Hono REST API ＆ SEP-2640 対応 読み取り専用 Streamable HTTP MCP サーバー** です。

- **MCP エンドポイント**: `https://hojo.2-38.com/mcp`（Streamable HTTP / 認証不要 / 読み取り専用）
- **Discovery JSON**: `https://hojo.2-38.com/.well-known/mcp.json`
- **Skill 定義（SEP-2640）**: `https://hojo.2-38.com/skill.md`（`skill://hojo-mcp/SKILL.md`）

## 主な特徴（トークン最適化）

- **巨大 Base64 添付ファイルを完全除外**: Jグランツ詳細APIの `application_guidelines` / `outline_of_grant` / `application_form` に含まれる数 MB の Base64 PDF データを除去し、ファイル名一覧のみ返却
- **HTML をクリーンな Markdown に変換**: タグ・スタイル・HTML エンティティを整形し、`max_chars`（デフォルト 4,000 / 最大 15,000）で安全に制限
- **日本語の自然な正規化**:
  - 都道府県省略形を自動補完（`"広島"` → `"広島県"`、`"東京"` → `"東京都"`、`"大阪"` → `"大阪府"`、`"全国"` 等、全47都道府県対応）
  - 補助上限額を日本語単位に整形（`500000` → `50万円`、`10000000` → `1,000万円`、`150000000` → `1億5,000万円`）
  - UTC 日時を JST に変換し、締切までの残り日数（`残り14日` / `本日締切` / `受付終了`）を付与
- **超軽量 MCP 定義**: `tools/list` 全体で 1,800 文字以下、レスポンスは `structuredContent` 重複なしのコンパクト Markdown のみ返却

---

## AIエージェントにそのまま貼る導入プロンプト

```text
日本の補助金・助成金（デジタル庁 Jグランツ）を検索できるよう、hojo MCP サーバーを接続してください。

- MCP Endpoint (Streamable HTTP / 認証不要 / 読み取り専用): https://hojo.2-38.com/mcp
- Skills over MCP (SEP-2640): skill://hojo-mcp/SKILL.md (https://hojo.2-38.com/skill.md)
- Discovery JSON: https://hojo.2-38.com/.well-known/mcp.json

接続後、必要に応じて https://hojo.2-38.com/skill.md（または skills/list・skills/get）を読み込み、search_subsidies / list_closing_soon / get_subsidy を使って最新公募情報を確認してください。
```

---

## MCP クライアント接続コマンド

### Claude Code
```bash
claude mcp add --transport http hojo https://hojo.2-38.com/mcp
```

### OpenAI Codex CLI
```bash
codex mcp add hojo --url https://hojo.2-38.com/mcp
```

### Gemini CLI
```bash
gemini mcp add --transport http hojo https://hojo.2-38.com/mcp
```

### Orca / 汎用 MCP クライアント設定（JSON）
```json
{
  "mcpServers": {
    "hojo": {
      "type": "http",
      "url": "https://hojo.2-38.com/mcp"
    }
  }
}
```

### MCP ツール一覧（すべて `readOnlyHint: true`）

| ツール名 | 主な引数 | 説明 |
| --- | --- | --- |
| `search_subsidies` | `keyword?`, `area?`, `acceptance?` (`open`\|`all`), `use_purpose?`, `employees?`, `sort?` (`deadline`\|`created`\|`start`), `limit?` | キーワード・都道府県等で補助金を検索（デフォルト募集中のみ） |
| `get_subsidy` | `id`, `max_chars?` | 補助金 ID の詳細を取得（HTML 整形済、Base64 除外済、添付ファイル名一覧付き） |
| `list_closing_soon` | `area?`, `keyword?`, `limit?` | 募集中の補助金を申請締切（JST）の近い順に一覧取得（残り日数付き） |

---

## Skills over MCP (SEP-2640)

`io.modelcontextprotocol/skills` 拡張に対応しており、`initialize`・`server/discover`・`skills/list`・`skills/get`・`resources/list`・`resources/read` を通じて `skills/hojo-mcp/SKILL.md`（SHA-256 ダイジェスト＆バイト長付き）を配信します。

```bash
# CLI からスキルを直接追加
npx skills add kandotrun/hojo

# HTTP から SKILL.md を直接取得
curl -s https://hojo.2-38.com/skill.md
```

---

## REST API 例

全エンドポイントで `?format=md` または `Accept: text/markdown` による Markdown 出力に対応しています。

```bash
# 広島県の募集中補助金を締切順で検索（JSON）
curl -s "https://hojo.2-38.com/v1/subsidies?area=広島&sort=deadline&limit=5"

# 締切間近の補助金を Markdown で取得
curl -s "https://hojo.2-38.com/v1/closing-soon?area=東京&limit=5&format=md"

# 補助金詳細を取得（.md で Markdown / Base64 除外済）
curl -s "https://hojo.2-38.com/v1/subsidies/a0WJ200000CDYCsMAP.md?maxChars=4000"

# ヘルスチェック / API ディレクトリ JSON
curl -s https://hojo.2-38.com/health
curl -s -H "Accept: application/json" https://hojo.2-38.com/
```

---

## 開発・テスト

```bash
npm ci
npm run typecheck
npm test
npx wrangler deploy --dry-run
```

## Feedback / 要望・不具合報告

不具合報告や機能要望は、人間・AI エージェントのどちらからでも統一窓口へ送れます（個人情報や API キーなどの秘密情報は含めないでください）。

- 仕様・Web 案内: https://kan.2-38.com/feedback
- AI エージェント向けスキル: https://kan.2-38.com/SKILL.md
- 公開 MCP: `https://kan.2-38.com/mcp`（`get_feedback_challenge` → `submit_feedback`、`project: "kandotrun/hojo"`）

## 出典・ライセンス

- データ出典: [デジタル庁 Jグランツ（jGrants）公開補助金API](https://www.jgrants-portal.go.jp/)
- 最新かつ正確な募集要項・締切日時は、必ず Jグランツ公式ページおよび公募要領でご確認ください。
- License: MIT
