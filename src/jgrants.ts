import {
  DEFAULT_MAX_CHARS,
  type NormalizedSubsidyDetail,
  type NormalizedSubsidySummary,
  type RawAttachment,
  clampMaxChars,
  compactArea,
  computeRemainingDays,
  extractAttachmentNames,
  formatDeadlineWithRemaining,
  formatJstDateTime,
  formatYen,
  htmlToMarkdown,
  normalizeArea,
  truncateDetail,
} from "./format";

export const JGRANTS_BASE_URL = "https://api.jgrants-portal.go.jp/exp";
export const USER_AGENT = "hojo.2-38.com/1.0";
export const DEFAULT_KEYWORDS = ["事業", "補助", "助成"] as const;
export const DEFAULT_KEYWORD = DEFAULT_KEYWORDS[0];
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 30;
export const LIST_CACHE_TTL_SECONDS = 900; // 15 min
export const DETAIL_CACHE_TTL_SECONDS = 3600; // 1 hour

export type AcceptanceMode = "open" | "all";
export type SortField = "deadline" | "created" | "start";
export type SortOrder = "ASC" | "DESC";

export interface SearchSubsidiesParams {
  keyword?: string;
  area?: string;
  acceptance?: AcceptanceMode;
  usePurpose?: string;
  industry?: string;
  employees?: string;
  sort?: SortField;
  order?: SortOrder;
  limit?: number;
}

export interface SearchSubsidiesResult {
  totalCount: number;
  returnedCount: number;
  query: {
    keyword: string | null;
    defaultKeywords?: readonly string[];
    area?: string;
    acceptance: AcceptanceMode;
    usePurpose?: string;
    industry?: string;
    employees?: string;
    sort: SortField;
    order: SortOrder;
    limit: number;
  };
  items: NormalizedSubsidySummary[];
}

export interface JGrantsClientOptions {
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
  disableCache?: boolean;
}

export class JGrantsInputError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = "JGrantsInputError";
  }
}

export class JGrantsUpstreamError extends Error {
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "JGrantsUpstreamError";
    this.status = status;
  }
}

interface RawListSubsidy {
  id?: string;
  name?: string | null;
  title?: string | null;
  target_area_search?: string | null;
  subsidy_max_limit?: number | null;
  acceptance_start_datetime?: string | null;
  acceptance_end_datetime?: string | null;
  target_number_of_employees?: string | null;
  institution_name?: string | null;
}

interface RawDetailSubsidy extends RawListSubsidy {
  subsidy_catch_phrase?: string | null;
  detail?: string | null;
  use_purpose?: string | null;
  industry?: string | null;
  target_area_detail?: string | null;
  subsidy_rate?: string | null;
  project_end_deadline?: string | null;
  request_reception_presence?: string | null;
  is_enable_multiple_request?: boolean | null;
  front_subsidy_detail_page_url?: string | null;
  application_guidelines?: RawAttachment[] | null;
  outline_of_grant?: RawAttachment[] | null;
  application_form?: RawAttachment[] | null;
}

interface RawListResponse {
  metadata?: {
    type?: string;
    resultset?: {
      count?: number;
    };
  };
  result?: RawListSubsidy[];
}

interface RawDetailResponse {
  metadata?: {
    type?: string;
    resultset?: {
      count?: number;
    };
  };
  result?: RawDetailSubsidy[];
}

function getEdgeCache(): Cache | null {
  try {
    const g = globalThis as unknown as { caches?: { default?: Cache } };
    return g.caches?.default ?? null;
  } catch {
    return null;
  }
}

export function clampLimit(value?: number): number {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return DEFAULT_LIMIT;
  }
  return Math.max(1, Math.min(MAX_LIMIT, Math.floor(value)));
}

export function validateKeyword(input?: string): string | null {
  const trimmed = input?.trim() ?? "";
  if (trimmed.length === 0) return null;
  if ([...trimmed].length < 2) {
    throw new JGrantsInputError(
      `keyword は2文字以上で指定してください（入力: "${trimmed}"）。例: "IT", "省エネ", "事業"`
    );
  }
  return trimmed;
}

function mapSortToUpstream(sort: SortField): string {
  switch (sort) {
    case "deadline":
      return "acceptance_end_datetime";
    case "start":
      return "acceptance_start_datetime";
    case "created":
    default:
      return "created_date";
  }
}

function defaultOrderForSort(sort: SortField): SortOrder {
  return sort === "deadline" ? "ASC" : "DESC";
}

function defaultPortalUrl(id: string): string {
  return `https://www.jgrants-portal.go.jp/subsidy/${encodeURIComponent(id)}`;
}

function normalizeSummary(
  raw: RawListSubsidy,
  nowMs: number,
  preferredArea?: string
): NormalizedSubsidySummary | null {
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!id) return null;
  const maxLimit =
    typeof raw.subsidy_max_limit === "number" && raw.subsidy_max_limit > 0
      ? raw.subsidy_max_limit
      : null;

  return {
    id,
    code: raw.name?.trim() || null,
    title: raw.title?.trim() || "(タイトル未設定)",
    maxLimit,
    maxLimitFormatted: formatYen(maxLimit),
    area: compactArea(raw.target_area_search, preferredArea),
    areaRaw: raw.target_area_search?.trim() || null,
    employees: raw.target_number_of_employees?.trim() || null,
    institution: raw.institution_name?.trim() || null,
    acceptanceStartJst: formatJstDateTime(raw.acceptance_start_datetime),
    acceptanceEndJst: formatJstDateTime(raw.acceptance_end_datetime),
    remainingDays: computeRemainingDays(raw.acceptance_end_datetime, nowMs),
    deadlineDisplay: formatDeadlineWithRemaining(raw.acceptance_end_datetime, nowMs),
    url: defaultPortalUrl(id),
  };
}

function normalizeDetail(
  raw: RawDetailSubsidy,
  nowMs: number,
  maxChars: number
): NormalizedSubsidyDetail | null {
  const base = normalizeSummary(raw, nowMs);
  if (!base) return null;

  const cleanedDetail = htmlToMarkdown(raw.detail);
  const { text, truncated, originalLength } = truncateDetail(cleanedDetail, maxChars);

  return {
    ...base,
    url: raw.front_subsidy_detail_page_url?.trim() || base.url,
    catchPhrase: raw.subsidy_catch_phrase?.trim() || null,
    subsidyRate: raw.subsidy_rate?.trim() || null,
    usePurpose: raw.use_purpose?.trim() || null,
    industry: raw.industry?.trim() || null,
    areaDetail: raw.target_area_detail?.trim() || null,
    projectEndDeadlineJst: formatJstDateTime(raw.project_end_deadline),
    requestReceptionPresence: raw.request_reception_presence?.trim() || null,
    multipleRequestAllowed:
      typeof raw.is_enable_multiple_request === "boolean"
        ? raw.is_enable_multiple_request
        : null,
    detail: text,
    detailTruncated: truncated,
    detailOriginalLength: originalLength,
    attachments: {
      guidelines: extractAttachmentNames(raw.application_guidelines),
      outline: extractAttachmentNames(raw.outline_of_grant),
      forms: extractAttachmentNames(raw.application_form),
    },
  };
}

function parseValidTimestamp(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function compareNullableTimestamps(
  a: number | null,
  b: number | null,
  order: SortOrder
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return order === "ASC" ? a - b : b - a;
}

function sortRawSubsidies(
  items: RawListSubsidy[],
  sort: SortField,
  order: SortOrder,
  isBroadSweep: boolean
): void {
  if (sort === "deadline") {
    items.sort((a, b) =>
      compareNullableTimestamps(
        parseValidTimestamp(a.acceptance_end_datetime),
        parseValidTimestamp(b.acceptance_end_datetime),
        order
      )
    );
  } else if (sort === "start") {
    items.sort((a, b) =>
      compareNullableTimestamps(
        parseValidTimestamp(a.acceptance_start_datetime),
        parseValidTimestamp(b.acceptance_start_datetime),
        order
      )
    );
  } else if (sort === "created" && isBroadSweep) {
    items.sort((a, b) =>
      compareNullableTimestamps(
        parseValidTimestamp(a.acceptance_start_datetime),
        parseValidTimestamp(b.acceptance_start_datetime),
        order
      )
    );
  }
}

function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function fetchCachedJson<T>(
  url: string,
  ttlSeconds: number,
  options?: JGrantsClientOptions,
  allowNotFound?: false
): Promise<T>;
async function fetchCachedJson<T>(
  url: string,
  ttlSeconds: number,
  options: JGrantsClientOptions | undefined,
  allowNotFound: true
): Promise<T | null>;
async function fetchCachedJson<T>(
  url: string,
  ttlSeconds: number,
  options: JGrantsClientOptions = {},
  allowNotFound = false
): Promise<T | null> {
  const fetchFn = options.fetchImpl ?? fetch;
  const cache = options.disableCache ? null : getEdgeCache();
  const cacheKey = new Request(url, { method: "GET" });

  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const cached: unknown = await hit.json();
        if (isJsonRecord(cached)) {
          return cached as T;
        }
      }
    } catch {
      // Ignore cache read failures and fall back to upstream
    }
  }

  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
    });
  } catch (err) {
    throw new JGrantsUpstreamError(
      `JグランツAPIへの接続に失敗しました: ${err instanceof Error ? err.message : String(err)}`,
      502
    );
  }

  if (!response.ok) {
    if (allowNotFound && response.status === 404) {
      return null;
    }
    throw new JGrantsUpstreamError(
      `JグランツAPIがエラーを返しました (HTTP ${response.status})`,
      response.status >= 400 && response.status < 500 ? 502 : 503
    );
  }

  const bodyText = await response.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    throw new JGrantsUpstreamError("JグランツAPIのJSON解析に失敗しました", 502);
  }
  if (!isJsonRecord(parsed)) {
    throw new JGrantsUpstreamError("JグランツAPIのJSON形式が不正です", 502);
  }

  if (cache) {
    try {
      const toCache = new Response(bodyText, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": `public, s-maxage=${ttlSeconds}`,
        },
      });
      await cache.put(cacheKey, toCache);
    } catch {
      // Non-fatal: cache write failure should not fail the request
    }
  }

  return parsed as T;
}

async function fetchSubsidiesForKeywords(
  keywords: readonly string[],
  baseQuery: Record<string, string>,
  options: JGrantsClientOptions
): Promise<{ items: RawListSubsidy[]; singleResponseCount?: number }> {
  if (keywords.length === 1) {
    const qs = new URLSearchParams({ keyword: keywords[0]!, ...baseQuery });
    const url = `${JGRANTS_BASE_URL}/v1/public/subsidies?${qs.toString()}`;
    const data = await fetchCachedJson<RawListResponse>(url, LIST_CACHE_TTL_SECONDS, options);
    const items = Array.isArray(data.result) ? data.result : [];
    const singleResponseCount =
      typeof data.metadata?.resultset?.count === "number"
        ? data.metadata.resultset.count
        : undefined;
    return { items, singleResponseCount };
  }

  const settled = await Promise.allSettled(
    keywords.map((kw) => {
      const qs = new URLSearchParams({ keyword: kw, ...baseQuery });
      const url = `${JGRANTS_BASE_URL}/v1/public/subsidies?${qs.toString()}`;
      return fetchCachedJson<RawListResponse>(url, LIST_CACHE_TTL_SECONDS, options);
    })
  );

  const merged: RawListSubsidy[] = [];
  let succeededCount = 0;
  let firstError: unknown = null;

  for (const res of settled) {
    if (res.status === "fulfilled") {
      succeededCount += 1;
      if (Array.isArray(res.value.result)) {
        merged.push(...res.value.result);
      }
    } else if (firstError === null) {
      firstError = res.reason;
    }
  }

  if (succeededCount === 0) {
    throw firstError instanceof Error
      ? firstError
      : new JGrantsUpstreamError("JグランツAPIの取得に失敗しました", 502);
  }

  return { items: merged };
}

export async function searchSubsidies(
  params: SearchSubsidiesParams = {},
  options: JGrantsClientOptions = {}
): Promise<SearchSubsidiesResult> {
  const explicitKeyword = validateKeyword(params.keyword);
  const isBroadSweep = explicitKeyword === null;
  const keywords: readonly string[] = isBroadSweep ? DEFAULT_KEYWORDS : [explicitKeyword];
  const area = normalizeArea(params.area);
  const acceptance: AcceptanceMode = params.acceptance === "all" ? "all" : "open";
  const sort: SortField =
    params.sort === "deadline" || params.sort === "start" || params.sort === "created"
      ? params.sort
      : "created";
  const order: SortOrder =
    params.order === "ASC" || params.order === "DESC"
      ? params.order
      : defaultOrderForSort(sort);
  const limit = clampLimit(params.limit);

  const baseQuery: Record<string, string> = {
    sort: mapSortToUpstream(sort),
    order,
    acceptance: acceptance === "open" ? "1" : "0",
  };
  if (area) baseQuery.target_area_search = area;
  if (params.usePurpose?.trim()) baseQuery.use_purpose = params.usePurpose.trim();
  if (params.industry?.trim()) baseQuery.industry = params.industry.trim();
  if (params.employees?.trim()) baseQuery.target_number_of_employees = params.employees.trim();

  const { items: rawList, singleResponseCount } = await fetchSubsidiesForKeywords(
    keywords,
    baseQuery,
    options
  );
  const nowMs = (options.nowMs ?? Date.now)();

  // Deduplicate by id while preserving order
  const deduped: RawListSubsidy[] = [];
  const seenIds = new Set<string>();
  for (const item of rawList) {
    const id = item && typeof item === "object" && typeof item.id === "string" ? item.id.trim() : "";
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    deduped.push(item);
  }

  // Deterministic client-side sort (always placing null/missing dates at the end)
  sortRawSubsidies(deduped, sort, order, isBroadSweep);

  const sliced = deduped.slice(0, limit);
  const items = sliced
    .map((raw) => normalizeSummary(raw, nowMs, area))
    .filter((x): x is NormalizedSubsidySummary => x !== null);

  const totalCount =
    singleResponseCount !== undefined && singleResponseCount > rawList.length
      ? singleResponseCount
      : deduped.length;

  return {
    totalCount,
    returnedCount: items.length,
    query: {
      keyword: explicitKeyword,
      ...(isBroadSweep ? { defaultKeywords: [...DEFAULT_KEYWORDS] } : {}),
      area,
      acceptance,
      usePurpose: params.usePurpose?.trim() || undefined,
      industry: params.industry?.trim() || undefined,
      employees: params.employees?.trim() || undefined,
      sort,
      order,
      limit,
    },
    items,
  };
}

export async function listClosingSoon(
  params: { area?: string; keyword?: string; limit?: number } = {},
  options: JGrantsClientOptions = {}
): Promise<SearchSubsidiesResult> {
  const explicitKeyword = validateKeyword(params.keyword);
  const isBroadSweep = explicitKeyword === null;
  const keywords: readonly string[] = isBroadSweep ? DEFAULT_KEYWORDS : [explicitKeyword];
  const area = normalizeArea(params.area);
  const limit = clampLimit(params.limit);

  const baseQuery: Record<string, string> = {
    sort: "acceptance_end_datetime",
    order: "ASC",
    acceptance: "1",
  };
  if (area) baseQuery.target_area_search = area;

  const { items: rawList } = await fetchSubsidiesForKeywords(keywords, baseQuery, options);
  const nowMs = (options.nowMs ?? Date.now)();

  const deduped: RawListSubsidy[] = [];
  const seenIds = new Set<string>();
  for (const item of rawList) {
    const id = item && typeof item === "object" && typeof item.id === "string" ? item.id.trim() : "";
    if (!id || seenIds.has(id)) continue;
    const endMs = parseValidTimestamp(item.acceptance_end_datetime);
    // Exclude already-expired subsidies in closing-soon list
    if (endMs !== null && endMs < nowMs) continue;
    seenIds.add(id);
    deduped.push(item);
  }

  deduped.sort((a, b) =>
    compareNullableTimestamps(
      parseValidTimestamp(a.acceptance_end_datetime),
      parseValidTimestamp(b.acceptance_end_datetime),
      "ASC"
    )
  );

  const sliced = deduped.slice(0, limit);
  const items = sliced
    .map((raw) => normalizeSummary(raw, nowMs, area))
    .filter((x): x is NormalizedSubsidySummary => x !== null);

  return {
    totalCount: deduped.length,
    returnedCount: items.length,
    query: {
      keyword: explicitKeyword,
      ...(isBroadSweep ? { defaultKeywords: [...DEFAULT_KEYWORDS] } : {}),
      area,
      acceptance: "open",
      sort: "deadline",
      order: "ASC",
      limit,
    },
    items,
  };
}

export async function getSubsidyById(
  idInput: string,
  maxChars: number = DEFAULT_MAX_CHARS,
  options: JGrantsClientOptions = {}
): Promise<NormalizedSubsidyDetail | null> {
  const id = idInput.trim();
  if (!id || !/^[A-Za-z0-9_-]{3,64}$/.test(id)) {
    throw new JGrantsInputError(
      `補助金IDの形式が不正です（入力: "${idInput}"）。search_subsidies で取得したIDを指定してください。`
    );
  }

  const url = `${JGRANTS_BASE_URL}/v1/public/subsidies/id/${encodeURIComponent(id)}`;
  const data = await fetchCachedJson<RawDetailResponse>(
    url,
    DETAIL_CACHE_TTL_SECONDS,
    options,
    true
  );
  if (!data) return null;
  const raw = Array.isArray(data.result) ? data.result[0] : undefined;
  if (!raw || typeof raw !== "object") return null;

  const nowMs = (options.nowMs ?? Date.now)();
  return normalizeDetail(raw, nowMs, clampMaxChars(maxChars));
}
