export const DEFAULT_MAX_CHARS = 4000;
export const MIN_MAX_CHARS = 200;
export const MAX_MAX_CHARS = 15000;

const PREFECTURES: readonly string[] = [
  "北海道",
  "青森県",
  "岩手県",
  "宮城県",
  "秋田県",
  "山形県",
  "福島県",
  "茨城県",
  "栃木県",
  "群馬県",
  "埼玉県",
  "千葉県",
  "東京都",
  "神奈川県",
  "新潟県",
  "富山県",
  "石川県",
  "福井県",
  "山梨県",
  "長野県",
  "岐阜県",
  "静岡県",
  "愛知県",
  "三重県",
  "滋賀県",
  "京都府",
  "大阪府",
  "兵庫県",
  "奈良県",
  "和歌山県",
  "鳥取県",
  "島根県",
  "岡山県",
  "広島県",
  "山口県",
  "徳島県",
  "香川県",
  "愛媛県",
  "高知県",
  "福岡県",
  "佐賀県",
  "長崎県",
  "熊本県",
  "大分県",
  "宮崎県",
  "鹿児島県",
  "沖縄県",
];

const PREFECTURE_MAP: Map<string, string> = (() => {
  const map = new Map<string, string>();
  map.set("全国", "全国");
  map.set("japan", "全国");
  map.set("nationwide", "全国");
  map.set("all", "全国");

  for (const pref of PREFECTURES) {
    map.set(pref, pref);
    if (pref === "北海道") {
      map.set("北海", "北海道");
    } else {
      const short = pref.slice(0, -1);
      map.set(short, pref);
    }
  }

  const romaji: Record<string, string> = {
    hokkaido: "北海道",
    aomori: "青森県",
    iwate: "岩手県",
    miyagi: "宮城県",
    akita: "秋田県",
    yamagata: "山形県",
    fukushima: "福島県",
    ibaraki: "茨城県",
    tochigi: "栃木県",
    gunma: "群馬県",
    saitama: "埼玉県",
    chiba: "千葉県",
    tokyo: "東京都",
    kanagawa: "神奈川県",
    niigata: "新潟県",
    toyama: "富山県",
    ishikawa: "石川県",
    fukui: "福井県",
    yamanashi: "山梨県",
    nagano: "長野県",
    gifu: "岐阜県",
    shizuoka: "静岡県",
    aichi: "愛知県",
    mie: "三重県",
    shiga: "滋賀県",
    kyoto: "京都府",
    osaka: "大阪府",
    hyogo: "兵庫県",
    nara: "奈良県",
    wakayama: "和歌山県",
    tottori: "鳥取県",
    shimane: "島根県",
    okayama: "岡山県",
    hiroshima: "広島県",
    yamaguchi: "山口県",
    tokushima: "徳島県",
    kagawa: "香川県",
    ehime: "愛媛県",
    kochi: "高知県",
    fukuoka: "福岡県",
    saga: "佐賀県",
    nagasaki: "長崎県",
    kumamoto: "熊本県",
    oita: "大分県",
    miyazaki: "宮崎県",
    kagoshima: "鹿児島県",
    okinawa: "沖縄県",
  };
  for (const [key, val] of Object.entries(romaji)) {
    map.set(key, val);
  }
  return map;
})();

export function normalizeArea(input?: string | null): string | undefined {
  if (!input) return undefined;
  const trimmed = input.replace(/[\s\u3000]+/g, "").trim();
  if (!trimmed) return undefined;
  const lookup = trimmed.normalize("NFKC").toLowerCase();
  return PREFECTURE_MAP.get(lookup) ?? trimmed;
}

export function formatYen(amount?: number | null): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return "上限記載なし";
  }
  const rounded = Math.round(amount);
  const oku = Math.floor(rounded / 100_000_000);
  const man = Math.floor((rounded % 100_000_000) / 10_000);
  const rem = rounded % 10_000;

  const parts: string[] = [];
  if (oku > 0) parts.push(`${oku.toLocaleString("en-US")}億`);
  if (man > 0) parts.push(`${man.toLocaleString("en-US")}万`);
  if (rem > 0) parts.push(rem.toLocaleString("en-US"));
  return `${parts.join("")}円`;
}

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatJstDateTime(iso?: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const d = new Date(ms + JST_OFFSET_MS);
  const yyyy = d.getUTCFullYear();
  const mm = pad2(d.getUTCMonth() + 1);
  const dd = pad2(d.getUTCDate());
  const hh = pad2(d.getUTCHours());
  const mi = pad2(d.getUTCMinutes());
  return `${yyyy}-${mm}-${dd} ${hh}:${mi} JST`;
}

export function computeRemainingDays(iso?: string | null, nowMs: number = Date.now()): number | null {
  if (!iso) return null;
  const endMs = Date.parse(iso);
  if (!Number.isFinite(endMs)) return null;
  if (endMs < nowMs) return -1;

  const endJstDay = Math.floor((endMs + JST_OFFSET_MS) / DAY_MS);
  const nowJstDay = Math.floor((nowMs + JST_OFFSET_MS) / DAY_MS);
  return Math.max(0, endJstDay - nowJstDay);
}

export function formatDeadlineWithRemaining(
  iso?: string | null,
  nowMs: number = Date.now()
): string {
  const formatted = formatJstDateTime(iso);
  if (!formatted) return "未設定";
  const remaining = computeRemainingDays(iso, nowMs);
  if (remaining === null) return formatted;
  if (remaining < 0) return `${formatted}（受付終了）`;
  if (remaining === 0) return `${formatted}（本日締切）`;
  return `${formatted}（残り${remaining}日）`;
}

export function compactArea(raw?: string | null, preferredArea?: string): string {
  if (!raw) return "未設定";
  const parts = Array.from(
    new Set(
      raw
        .split(/[\/／、,，]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
  if (parts.length === 0) return "未設定";
  if (parts.includes("全国") && parts.length >= 2) return "全国";
  if (parts.length >= 47) return "全国";
  if (parts.length <= 4) return parts.join("・");

  if (preferredArea && parts.includes(preferredArea)) {
    return `${preferredArea} 他${parts.length - 1}地域`;
  }
  return `${parts.slice(0, 3).join("・")} 他${parts.length - 3}地域`;
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  yen: "¥",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  middot: "·",
  copy: "©",
  reg: "®",
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
        ? String.fromCodePoint(code)
        : match;
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
        ? String.fromCodePoint(code)
        : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

const HTML_ATTR_RE =
  /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g;

function extractHrefAttr(attrs: string): string | null {
  HTML_ATTR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = HTML_ATTR_RE.exec(attrs)) !== null) {
    if (match[1]?.toLowerCase() === "href") {
      return match[2] ?? match[3] ?? match[4] ?? "";
    }
  }
  return null;
}

function replaceAnchorTags(
  html: string,
  renderAnchor: (rawHref: string, inner: string) => string,
): string {
  // Match exact <a> opening tags directly on `html` so Unicode characters whose
  // lowercase expansion changes length (e.g. U+0130 "İ") never shift offsets.
  const openAnchorRe = /<a(?=[\s/>])/gi;
  const closeAnchorRe = /<\/a\s*>/gi;
  let out = "";
  let pos = 0;

  while (pos < html.length) {
    openAnchorRe.lastIndex = pos;
    const openMatch = openAnchorRe.exec(html);
    if (!openMatch) {
      out += html.slice(pos);
      break;
    }

    const start = openMatch.index;

    // Scan opening tag attributes in a quote-aware manner so '>' inside quotes does not end the tag.
    let openEnd = -1;
    let quote: '"' | "'" | null = null;
    for (let i = start + 2; i < html.length; i++) {
      const ch = html.charAt(i);
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        openEnd = i;
        break;
      }
    }

    if (openEnd === -1) {
      out += html.slice(pos);
      break;
    }

    const attrs = html.slice(start + 2, openEnd);
    if (/(?:^|[\s"'])\/\s*$/.test(attrs)) {
      out += html.slice(pos, openEnd + 1);
      pos = openEnd + 1;
      continue;
    }

    const rawHref = extractHrefAttr(attrs);
    if (rawHref === null) {
      // Non-link anchor (e.g. <a name="..."> or <a data-href="...">): drop the opening tag only
      // so nested formatting or links remain intact.
      out += html.slice(pos, start);
      pos = openEnd + 1;
      continue;
    }

    closeAnchorRe.lastIndex = openEnd + 1;
    const closeMatch = closeAnchorRe.exec(html);
    if (!closeMatch) {
      // No closing </a> exists anywhere in the remainder, so no later <a href> can match either.
      out += html.slice(pos, start);
      out += html.slice(openEnd + 1);
      break;
    }

    const inner = html.slice(openEnd + 1, closeMatch.index);
    out += html.slice(pos, start);
    out += renderAnchor(rawHref, inner);
    pos = closeMatch.index + closeMatch[0].length;
  }

  return out;
}

function findHtmlTagEnd(
  html: string,
  from: number,
  lastDoubleQuote: number,
  lastSingleQuote: number,
  lastGt: number,
): number {
  if (from > lastGt) return -1;
  let quote: '"' | "'" | null = null;
  for (let i = from; i < html.length; i++) {
    const ch = html.charAt(i);
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' && i < lastDoubleQuote) {
      quote = '"';
    } else if (ch === "'" && i < lastSingleQuote) {
      quote = "'";
    } else if (ch === ">") {
      return i;
    }
  }
  return -1;
}

function stripNonContentHtml(html: string): string {
  const lastDoubleQuote = html.lastIndexOf('"');
  const lastSingleQuote = html.lastIndexOf("'");
  const lastGt = html.lastIndexOf(">");
  const closeScriptRe = /<\/script\s*>/gi;
  const closeStyleRe = /<\/style\s*>/gi;

  let hasCommentClose = true;
  let hasScriptClose = true;
  let hasStyleClose = true;
  let out = "";
  let pos = 0;

  while (pos < html.length) {
    const lt = html.indexOf("<", pos);
    if (lt === -1) {
      out += html.slice(pos);
      break;
    }

    out += html.slice(pos, lt);

    if (html.startsWith("<!--", lt)) {
      if (hasCommentClose) {
        const closeIdx = html.indexOf("-->", lt + 4);
        if (closeIdx !== -1) {
          pos = closeIdx + 3;
          continue;
        }
        hasCommentClose = false;
      }
      out += "<!--";
      pos = lt + 4;
      continue;
    }

    const next = html.charAt(lt + 1);
    if (next === "/" || (next >= "A" && next <= "Z") || (next >= "a" && next <= "z")) {
      let nameEnd = lt + (next === "/" ? 2 : 1);
      while (nameEnd < html.length) {
        const c = html.charCodeAt(nameEnd);
        const isTagNameChar =
          (c >= 65 && c <= 90) || // A-Z
          (c >= 97 && c <= 122) || // a-z
          (c >= 48 && c <= 57) || // 0-9
          c === 45 || // -
          c === 58; // :
        if (!isTagNameChar) break;
        nameEnd += 1;
      }

      const openEnd = findHtmlTagEnd(
        html,
        nameEnd,
        lastDoubleQuote,
        lastSingleQuote,
        lastGt,
      );
      if (openEnd === -1) {
        out += html.slice(lt);
        break;
      }

      if (next !== "/") {
        const tagName = html.slice(lt + 1, nameEnd).toLowerCase();
        const afterName = html.charAt(nameEnd);
        const validBoundary =
          afterName === ">" || afterName === "/" || /\s/.test(afterName);

        if (validBoundary && (tagName === "script" || tagName === "style")) {
          const isScript = tagName === "script";
          const canClose = isScript ? hasScriptClose : hasStyleClose;
          if (canClose) {
            const closeRe = isScript ? closeScriptRe : closeStyleRe;
            closeRe.lastIndex = openEnd + 1;
            const closeMatch = closeRe.exec(html);
            if (closeMatch) {
              pos = closeMatch.index + closeMatch[0].length;
              continue;
            }
            if (isScript) {
              hasScriptClose = false;
            } else {
              hasStyleClose = false;
            }
          }
        }
      }

      out += html.slice(lt, openEnd + 1);
      pos = openEnd + 1;
      continue;
    }

    out += "<";
    pos = lt + 1;
  }

  return out;
}

export function htmlToMarkdown(raw?: string | null): string {
  if (!raw) return "";

  let s = raw.replace(/\r\n?/g, "\n");
  // Drop script/style blocks and HTML comments (including MS Word conditional comments)
  // in a single linear, quote-aware pass.
  s = stripNonContentHtml(s);

  // Stash rendered links behind a collision-free placeholder so later tag stripping
  // and entity decoding do not strip decoded angle brackets or double-decode URLs.
  let linkSentinel: string | null = null;
  let decodedForCollisionCheck: string | null = null;
  const getLinkSentinel = (): string => {
    if (linkSentinel !== null) return linkSentinel;
    decodedForCollisionCheck = decodeHtmlEntities(s);
    const nonce =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "")
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
    let candidate = `\uE000HOJOLINK_${nonce}_`;
    let salt = 0;
    while (s.includes(candidate) || decodedForCollisionCheck.includes(candidate)) {
      salt += 1;
      candidate = `\uE000HOJOLINK_${nonce}_${salt}_`;
    }
    linkSentinel = candidate;
    return linkSentinel;
  };
  const renderedLinks: string[] = [];

  // Links: <a href="...">text</a>
  s = replaceAnchorTags(s, (rawHref, inner) => {
    const href = decodeHtmlEntities(rawHref.trim());
    const label = decodeHtmlEntities(inner.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    let rendered: string;
    if (!href || !/^https?:\/\//i.test(href)) {
      rendered = label;
    } else if (!label || label === href) {
      rendered = href;
    } else {
      rendered = `[${label}](${href})`;
    }
    if (!rendered) return "";
    const idx = renderedLinks.push(rendered) - 1;
    return `${getLinkSentinel()}${idx}\uE001`;
  });

  const isVisiblyEmpty = (rawHtmlInner: string): boolean =>
    decodeHtmlEntities(rawHtmlInner).replace(/[\s\u00a0\u3000]+/g, "") === "";

  // Headings
  s = s.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, (_m, _level: string, inner: string) => {
    const clean = inner
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return clean && !isVisiblyEmpty(clean) ? `\n\n### ${clean}\n\n` : "\n";
  });

  // Bold / strong (only inline non-empty)
  s = s.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi, (_m, _tag: string, inner: string) => {
    const normalized = inner
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ");
    const clean = normalized.trim();
    if (!clean || isVisiblyEmpty(clean)) return normalized;
    return `**${clean}**`;
  });

  // List items
  s = s.replace(/<li\b[^>]*>/gi, "\n- ");
  s = s.replace(/<\/li>/gi, "");
  s = s.replace(/<\/?(ul|ol)\b[^>]*>/gi, "\n");

  // Line breaks & block elements
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<\/(p|div|section|article|blockquote|table|tr|dl|dt|dd)>/gi, "\n\n");
  s = s.replace(/<(td|th)\b[^>]*>/gi, " ");
  s = s.replace(/<\/(td|th)>/gi, " | ");

  // Strip remaining HTML tags
  s = s.replace(/<[^>]+>/g, "");

  // Decode entities
  s = decodeHtmlEntities(s);

  // Restore rendered links after tag stripping and entity decoding
  if (renderedLinks.length > 0) {
    const escapedSentinel = getLinkSentinel().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    s = s.replace(new RegExp(`${escapedSentinel}(\\d+)\uE001`, "g"), (_m, idxStr: string) => {
      return renderedLinks[Number(idxStr)] ?? "";
    });
  }

  // Clean whitespace line by line
  const lines = s
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim());

  // Collapse consecutive blank lines
  const collapsed: string[] = [];
  let blankRun = 0;
  for (const line of lines) {
    if (line === "") {
      blankRun += 1;
      if (blankRun <= 1 && collapsed.length > 0) {
        collapsed.push("");
      }
    } else {
      blankRun = 0;
      collapsed.push(line);
    }
  }

  return collapsed.join("\n").trim();
}

export function clampMaxChars(value?: number): number {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return DEFAULT_MAX_CHARS;
  }
  return Math.max(MIN_MAX_CHARS, Math.min(MAX_MAX_CHARS, Math.floor(value)));
}

export function truncateDetail(
  text: string,
  maxChars: number = DEFAULT_MAX_CHARS
): { text: string; truncated: boolean; originalLength: number } {
  const limit = clampMaxChars(maxChars);
  const originalLength = text.length;
  if (originalLength <= limit) {
    return { text, truncated: false, originalLength };
  }
  // Keep the existing UTF-16 length budget without splitting a surrogate pair.
  const end = /[\uD800-\uDBFF]/.test(text.charAt(limit - 1)) ? limit - 1 : limit;
  const sliced = text.slice(0, end).trimEnd();
  return {
    text: `${sliced}\n\n…（全${originalLength.toLocaleString("en-US")}文字中 ${limit.toLocaleString("en-US")}文字まで表示。全文は公式ページ参照）`,
    truncated: true,
    originalLength,
  };
}

export interface RawAttachment {
  name?: string | null;
  data?: string | null;
  [key: string]: unknown;
}

export function extractAttachmentNames(attachments?: RawAttachment[] | null): string[] {
  if (!Array.isArray(attachments) || attachments.length === 0) return [];
  const names: string[] = [];
  const seen = new Set<string>();
  for (const item of attachments) {
    if (!item || typeof item !== "object") continue;
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (name && !seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return names;
}

export interface NormalizedSubsidySummary {
  id: string;
  code: string | null;
  title: string;
  maxLimit: number | null;
  maxLimitFormatted: string;
  area: string;
  areaRaw: string | null;
  employees: string | null;
  institution: string | null;
  acceptanceStartJst: string | null;
  acceptanceEndJst: string | null;
  remainingDays: number | null;
  deadlineDisplay: string;
  url: string;
}

export interface NormalizedSubsidyDetail extends NormalizedSubsidySummary {
  catchPhrase: string | null;
  subsidyRate: string | null;
  usePurpose: string | null;
  industry: string | null;
  areaDetail: string | null;
  projectEndDeadlineJst: string | null;
  requestReceptionPresence: string | null;
  multipleRequestAllowed: boolean | null;
  detail: string;
  detailTruncated: boolean;
  detailOriginalLength: number;
  attachments: {
    guidelines: string[];
    outline: string[];
    forms: string[];
  };
}

export function formatSubsidyListMarkdown(
  items: NormalizedSubsidySummary[],
  meta: {
    heading: string;
    totalCount: number;
    keyword: string | null;
    defaultKeywords?: readonly string[];
    area?: string;
    acceptance: "open" | "all";
    sort: string;
  }
): string {
  const keywordFilter = meta.keyword
    ? `keyword="${meta.keyword}"`
    : `keyword=(広域: ${(meta.defaultKeywords ?? ["事業", "補助", "助成"]).join("/")})`;
  const filters: string[] = [keywordFilter];
  if (meta.area) filters.push(`area="${meta.area}"`);
  filters.push(meta.acceptance === "open" ? "募集中のみ" : "終了分含む");

  const lines: string[] = [
    `# ${meta.heading}`,
    `条件: ${filters.join(" / ")} ｜ ヒット: ${meta.totalCount}件（表示: ${items.length}件）`,
    "",
  ];

  if (items.length === 0) {
    lines.push("該当する補助金が見つかりませんでした。");
    lines.push("- キーワードを短くする・別表現にする、または `acceptance: \"all\"` や `area` なしでお試しください。");
    return lines.join("\n");
  }

  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    lines.push(`${i + 1}. **${item.title}** (\`${item.id}\`)`);
    const metaParts = [
      `上限: ${item.maxLimitFormatted}`,
      `地域: ${item.area}`,
      `締切: ${item.deadlineDisplay}`,
    ];
    if (item.employees) {
      metaParts.push(`対象: ${item.employees}`);
    }
    lines.push(`   - ${metaParts.join(" ｜ ")}`);
  }

  lines.push("");
  lines.push("詳細確認は `get_subsidy(id)` または `GET /v1/subsidies/{id}` を使用してください。出典: デジタル庁 Jグランツ");
  return lines.join("\n");
}

export function formatSubsidyDetailMarkdown(item: NormalizedSubsidyDetail): string {
  const lines: string[] = [
    `# ${item.title}`,
    "",
    `- **ID**: \`${item.id}\`${item.code ? `（管理番号: ${item.code}）` : ""}`,
  ];

  if (item.catchPhrase) {
    lines.push(`- **キャッチフレーズ**: ${item.catchPhrase}`);
  }
  lines.push(`- **上限額**: ${item.maxLimitFormatted}${item.subsidyRate ? ` ｜ **補助率**: ${item.subsidyRate}` : ""}`);
  lines.push(
    `- **募集期間**: ${item.acceptanceStartJst ?? "未設定"} 〜 ${item.deadlineDisplay}`
  );
  if (item.projectEndDeadlineJst) {
    lines.push(`- **事業終了期限**: ${item.projectEndDeadlineJst}`);
  }
  lines.push(
    `- **対象地域**: ${item.area}${item.areaDetail && item.areaDetail !== item.area ? `（詳細: ${item.areaDetail}）` : ""}`
  );
  if (item.employees) lines.push(`- **対象従業員数**: ${item.employees}`);
  if (item.industry) lines.push(`- **対象業種**: ${item.industry}`);
  if (item.usePurpose) lines.push(`- **利用目的**: ${item.usePurpose}`);
  if (item.institution && item.institution !== item.title) {
    lines.push(`- **実施機関**: ${item.institution}`);
  }

  const flags: string[] = [];
  if (item.requestReceptionPresence) flags.push(`電子申請受付: ${item.requestReceptionPresence}`);
  if (item.multipleRequestAllowed !== null) {
    flags.push(`複数申請: ${item.multipleRequestAllowed ? "可" : "不可"}`);
  }
  if (flags.length > 0) lines.push(`- **申請条件**: ${flags.join(" ｜ ")}`);

  lines.push(`- **公式ページ**: ${item.url}`);

  const allAttachments = [
    ...item.attachments.guidelines.map((n) => `公募要領: ${n}`),
    ...item.attachments.outline.map((n) => `交付要綱等: ${n}`),
    ...item.attachments.forms.map((n) => `申請様式: ${n}`),
  ];
  if (allAttachments.length > 0) {
    lines.push("");
    lines.push(`## 添付資料一覧（${allAttachments.length}件・Base64除外済）`);
    for (const entry of allAttachments) {
      lines.push(`- ${entry}`);
    }
  }

  lines.push("");
  lines.push("## 概要");
  lines.push(item.detail || "概要の記載はありません。公式ページをご確認ください。");
  lines.push("");
  lines.push("出典: デジタル庁 Jグランツ（最新要件は公式公募要領をご確認ください）");

  return lines.join("\n");
}
