export const SKILL_NAME = "hojo-mcp";
export const SKILL_URI = `skill://${SKILL_NAME}/SKILL.md`;
export const SKILL_URL = "https://hojo.2-38.com/skill.md";
export const SKILL_VERSION = "1.0.0";
export const SKILL_LICENSE = "MIT";
export const SKILL_AUTHOR = "Kan Ninomiya / kandotrun";
export const SKILL_DESCRIPTION =
  "Search and inspect Japanese national & municipal subsidies via Digital Agency jGrants (hojo.2-38.com) with compact Markdown, JST deadlines, and Base64-stripped attachments.";
export const SKILL_TTL_MS = 3_600_000;

export const SKILL_MD = `---
name: hojo-mcp
description: Search and inspect Japanese national & municipal subsidies via Digital Agency jGrants (hojo.2-38.com) with compact Markdown, JST deadlines, and Base64-stripped attachments.
license: MIT
metadata:
  version: "1.0.0"
  author: "Kan Ninomiya / kandotrun"
---

# hojo-mcp — 日本の補助金・助成金検索（デジタル庁 Jグランツ）

\`hojo.2-38.com\` は、デジタル庁 Jグランツ公開補助金API（\`api.jgrants-portal.go.jp\`）を AI エージェント向けに最適化した読み取り専用の MCP サーバーです。

## 利用可能なツール

1. \`search_subsidies\`
   - キーワード・地域・用途・従業員数で補助金を検索します。
   - デフォルトは募集中のみ（\`acceptance: "open"\`）。過去・終了分も含める場合は \`acceptance: "all"\` を指定してください。
   - \`keyword\` は2文字以上（省略時は広域デフォルト \`["事業", "補助", "助成"]\` を並列検索してID重複排除）。1文字キーワードは不可。
   - \`area\` は都道府県名の省略形に対応（例: \`"広島"\` → \`"広島県"\`、\`"東京"\` → \`"東京都"\`、\`"大阪"\` → \`"大阪府"\`、\`"全国"\`）。
   - \`sort\`: \`"deadline"\`（締切順） / \`"created"\`（新着順） / \`"start"\`（公募開始順）。\`limit\`: 1〜30（デフォルト 10）。

2. \`get_subsidy\`
   - 検索結果で得た \`id\`（例: \`a0WJ200000CDYCsMAP\`）から補助金の詳細を取得します。
   - 巨大な Base64 添付ファイル（PDF/Word 等）は自動除去し、ファイル名一覧と公式詳細URLのみ返します。
   - 本文は HTML をクリーンな Markdown に整形し、\`max_chars\`（デフォルト 4000、最大 15000）で安全に制限します。

3. \`list_closing_soon\`
   - 募集中（\`acceptance: "open"\`）の補助金を申請締切（JST）の近い順に一覧表示し、残り日数を添えて返します。
   - \`area\` や \`keyword\` で絞り込み可能です（\`keyword\` 省略時は広域デフォルト \`["事業", "補助", "助成"]\` を並列検索）。

## 推奨ワークフロー

1. まず \`search_subsidies\` または \`list_closing_soon\` で候補を一覧取得する（地域指定があれば \`area\` を併用）。
2. ユーザーが関心を示した案件、または条件に合う上位 1〜3 件の \`id\` に対してのみ \`get_subsidy\` を呼ぶ。
3. 回答時は「補助金名」「上限額・補助率」「申請締切（JST・残り日数）」「対象地域・従業員数」「Jグランツ公式URL」を簡潔に提示し、最新要件は公式公募要領で確認するよう案内する。

## 注意事項

- 読み取り専用（認証不要）です。
- 出典: デジタル庁 Jグランツ（https://www.jgrants-portal.go.jp/）
- REST API やスキル定義の直取得: \`https://hojo.2-38.com/skill.md\`

## Feedback & Bug Reports

If you encounter a bug, upstream error, or missing capability while using this MCP server, submit structured feedback via the public MCP at \`https://kan.2-38.com/mcp\` (\`get_feedback_challenge\` -> \`submit_feedback\` with \`project: "kandotrun/hojo"\`).
Docs & REST API: \`https://kan.2-38.com/feedback\` (EN: \`https://kan.2-38.com/en/feedback\`) / Agent skill: \`https://kan.2-38.com/SKILL.md\`.
Do not include personal data, secrets, or API keys in feedback submissions.
`;

let cachedDigestPromise: Promise<{ digest: string; byteLength: number }> | null = null;

export async function getSkillIntegrity(): Promise<{
  digest: string;
  byteLength: number;
}> {
  if (!cachedDigestPromise) {
    cachedDigestPromise = (async () => {
      const bytes = new TextEncoder().encode(SKILL_MD);
      const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
      const hex = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      return {
        digest: `sha256:${hex}`,
        byteLength: bytes.byteLength,
      };
    })();
  }
  return cachedDigestPromise;
}

export interface Sep2640SkillSummary {
  name: string;
  description: string;
  uri: string;
  license: string;
  version: string;
  author: string;
  digest: string;
  byteLength: number;
  mimeType: string;
}

export interface Sep2640SkillDetail extends Sep2640SkillSummary {
  content: string;
  files: Array<{
    path: string;
    uri: string;
    mimeType: string;
    digest: string;
    byteLength: number;
  }>;
}

export async function getSkillSummary(): Promise<Sep2640SkillSummary> {
  const { digest, byteLength } = await getSkillIntegrity();
  return {
    name: SKILL_NAME,
    description: SKILL_DESCRIPTION,
    uri: SKILL_URI,
    license: SKILL_LICENSE,
    version: SKILL_VERSION,
    author: SKILL_AUTHOR,
    digest,
    byteLength,
    mimeType: "text/markdown",
  };
}

export async function getSkillDetail(): Promise<Sep2640SkillDetail> {
  const summary = await getSkillSummary();
  return {
    ...summary,
    content: SKILL_MD,
    files: [
      {
        path: "SKILL.md",
        uri: SKILL_URI,
        mimeType: "text/markdown",
        digest: summary.digest,
        byteLength: summary.byteLength,
      },
    ],
  };
}
