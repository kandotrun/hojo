import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_KEYWORDS,
  JGrantsUpstreamError,
  getSubsidyById,
  listClosingSoon,
  searchSubsidies,
} from "../src/jgrants";

const FIXED_NOW = Date.parse("2026-12-11T01:00:00.000Z"); // 2026-12-11 10:00 JST

interface MockItem {
  id: string;
  name?: string | null;
  title: string;
  target_area_search?: string | null;
  subsidy_max_limit?: number | null;
  acceptance_start_datetime?: string | null;
  acceptance_end_datetime?: string | null;
  target_number_of_employees?: string | null;
  institution_name?: string | null;
}

const ITEMS_BY_KEYWORD: Record<string, MockItem[]> = {
  事業: [
    {
      id: "ID_LATE",
      title: "IT導入支援事業",
      target_area_search: "広島県",
      subsidy_max_limit: 4_500_000,
      acceptance_start_datetime: "2026-04-01T00:00:00.000Z",
      acceptance_end_datetime: "2027-03-31T14:59:00.000Z",
    },
    {
      id: "ID_SHARED_JB",
      title: "共通事業補助金（事業側）",
      target_area_search: "広島県",
      subsidy_max_limit: 2_000_000,
      acceptance_start_datetime: "2026-06-01T00:00:00.000Z",
      acceptance_end_datetime: "2026-12-28T08:00:00.000Z",
    },
    {
      id: "ID_NULL_DATES",
      title: "締切未定の事業",
      target_area_search: "広島県",
      subsidy_max_limit: 1_000_000,
      acceptance_start_datetime: null,
      acceptance_end_datetime: null,
    },
    {
      id: "ID_EXPIRED",
      title: "受付終了済み事業",
      target_area_search: "広島県",
      subsidy_max_limit: 500_000,
      acceptance_start_datetime: "2025-04-01T00:00:00.000Z",
      acceptance_end_datetime: "2026-12-01T08:00:00.000Z",
    },
  ],
  補助: [
    {
      id: "ID_SHARED_JB",
      title: "共通事業補助金（補助側・重複）",
      target_area_search: "広島県",
      subsidy_max_limit: 2_000_000,
      acceptance_start_datetime: "2026-06-01T00:00:00.000Z",
      acceptance_end_datetime: "2026-12-28T08:00:00.000Z",
    },
    {
      id: "ID_SOON_HOJO",
      title: "省エネ設備補助金",
      target_area_search: "広島県",
      subsidy_max_limit: 10_000_000,
      acceptance_start_datetime: "2026-11-01T00:00:00.000Z",
      acceptance_end_datetime: "2026-12-18T08:00:00.000Z",
    },
  ],
  助成: [
    {
      id: "ID_SOONEST_JOSEI",
      title: "IT人材育成助成金",
      target_area_search: "広島県",
      subsidy_max_limit: 3_000_000,
      acceptance_start_datetime: "2026-12-05T00:00:00.000Z",
      acceptance_end_datetime: "2026-12-15T08:00:00.000Z",
    },
    {
      id: "ID_LATE",
      title: "IT導入支援事業（助成側・重複）",
      target_area_search: "広島県",
      subsidy_max_limit: 4_500_000,
      acceptance_start_datetime: "2026-04-01T00:00:00.000Z",
      acceptance_end_datetime: "2027-03-31T14:59:00.000Z",
    },
  ],
  省エネ: [
    {
      id: "ID_SOON_HOJO",
      title: "省エネ設備補助金",
      target_area_search: "広島県",
      subsidy_max_limit: 10_000_000,
      acceptance_start_datetime: "2026-11-01T00:00:00.000Z",
      acceptance_end_datetime: "2026-12-18T08:00:00.000Z",
    },
  ],
};

function createKeywordMockFetch(options: {
  capturedUrls?: string[];
  failingKeywords?: Record<string, "http503" | "network">;
} = {}): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const urlStr =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    options.capturedUrls?.push(urlStr);
    const u = new URL(urlStr);
    const kw = u.searchParams.get("keyword") ?? "";

    const failure = options.failingKeywords?.[kw];
    if (failure === "network") {
      throw new Error(`Simulated network failure for ${kw}`);
    }
    if (failure === "http503") {
      return new Response("Service Unavailable", { status: 503 });
    }

    const list = ITEMS_BY_KEYWORD[kw] ?? [];
    return new Response(
      JSON.stringify({
        metadata: { resultset: { count: list.length } },
        result: list,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;
}

describe("jGrants multi-keyword default broad sweep", () => {
  it("queries all 3 default keywords in parallel, deduplicates by id, and forwards filters", async () => {
    const urls: string[] = [];
    const res = await searchSubsidies(
      {
        area: "広島",
        acceptance: "open",
        usePurpose: "設備整備・IT導入をしたい",
        industry: "情報通信業",
        employees: "300名以下",
        sort: "deadline",
        order: "ASC",
        limit: 10,
      },
      { fetchImpl: createKeywordMockFetch({ capturedUrls: urls }), nowMs: () => FIXED_NOW, disableCache: true }
    );

    expect(urls).toHaveLength(3);
    const requestedKeywords = urls.map((u) => new URL(u).searchParams.get("keyword"));
    expect(requestedKeywords).toEqual([...DEFAULT_KEYWORDS]);

    for (const u of urls) {
      const sp = new URL(u).searchParams;
      expect(sp.get("target_area_search")).toBe("広島県");
      expect(sp.get("acceptance")).toBe("1");
      expect(sp.get("use_purpose")).toBe("設備整備・IT導入をしたい");
      expect(sp.get("industry")).toBe("情報通信業");
      expect(sp.get("target_number_of_employees")).toBe("300名以下");
      expect(sp.get("sort")).toBe("acceptance_end_datetime");
      expect(sp.get("order")).toBe("ASC");
    }

    expect(res.query.keyword).toBeNull();
    expect(res.query.defaultKeywords).toEqual([...DEFAULT_KEYWORDS]);
    // 6 unique IDs across the 3 keyword responses (2 duplicates removed)
    expect(res.totalCount).toBe(6);
    expect(res.returnedCount).toBe(6);
    expect(res.items.map((x) => x.id)).toEqual([
      "ID_EXPIRED",
      "ID_SOONEST_JOSEI",
      "ID_SOON_HOJO",
      "ID_SHARED_JB",
      "ID_LATE",
      "ID_NULL_DATES",
    ]);
    // First-seen record wins during deduplication
    expect(res.items.find((x) => x.id === "ID_SHARED_JB")?.title).toBe("共通事業補助金（事業側）");
  });

  it("treats blank/whitespace keyword as omitted broad sweep and slices after global sort", async () => {
    const urls: string[] = [];
    const res = await searchSubsidies(
      { keyword: "   ", area: "広島", sort: "deadline", order: "ASC", limit: 2 },
      { fetchImpl: createKeywordMockFetch({ capturedUrls: urls }), nowMs: () => FIXED_NOW, disableCache: true }
    );

    expect(urls).toHaveLength(3);
    expect(res.query.keyword).toBeNull();
    expect(res.query.defaultKeywords).toEqual([...DEFAULT_KEYWORDS]);
    expect(res.totalCount).toBe(6);
    expect(res.returnedCount).toBe(2);
    expect(res.items.map((x) => x.id)).toEqual(["ID_EXPIRED", "ID_SOONEST_JOSEI"]);
  });

  it("sorts deadline DESC with null dates still placed at the end", async () => {
    const res = await searchSubsidies(
      { area: "広島", sort: "deadline", order: "DESC", limit: 10 },
      { fetchImpl: createKeywordMockFetch(), nowMs: () => FIXED_NOW, disableCache: true }
    );

    expect(res.items.map((x) => x.id)).toEqual([
      "ID_LATE",
      "ID_SHARED_JB",
      "ID_SOON_HOJO",
      "ID_SOONEST_JOSEI",
      "ID_EXPIRED",
      "ID_NULL_DATES",
    ]);
  });

  it("sorts start ASC/DESC and created DESC fallback by acceptance_start_datetime with null dates at the end", async () => {
    const startAsc = await searchSubsidies(
      { area: "広島", sort: "start", order: "ASC", limit: 10 },
      { fetchImpl: createKeywordMockFetch(), nowMs: () => FIXED_NOW, disableCache: true }
    );
    expect(startAsc.items.map((x) => x.id)).toEqual([
      "ID_EXPIRED",
      "ID_LATE",
      "ID_SHARED_JB",
      "ID_SOON_HOJO",
      "ID_SOONEST_JOSEI",
      "ID_NULL_DATES",
    ]);

    const createdDesc = await searchSubsidies(
      { area: "広島", sort: "created", order: "DESC", limit: 10 },
      { fetchImpl: createKeywordMockFetch(), nowMs: () => FIXED_NOW, disableCache: true }
    );
    expect(createdDesc.items.map((x) => x.id)).toEqual([
      "ID_SOONEST_JOSEI",
      "ID_SOON_HOJO",
      "ID_SHARED_JB",
      "ID_LATE",
      "ID_EXPIRED",
      "ID_NULL_DATES",
    ]);
  });

  it("tolerates partial upstream failures via Promise.allSettled and throws only when all 3 fail", async () => {
    const urlsPartial: string[] = [];
    const partial = await searchSubsidies(
      { area: "広島", sort: "deadline", order: "ASC", limit: 10 },
      {
        fetchImpl: createKeywordMockFetch({
          capturedUrls: urlsPartial,
          failingKeywords: { 助成: "http503" },
        }),
        nowMs: () => FIXED_NOW,
        disableCache: true,
      }
    );

    expect(urlsPartial).toHaveLength(3);
    expect(partial.totalCount).toBe(5);
    expect(partial.items.map((x) => x.id)).toEqual([
      "ID_EXPIRED",
      "ID_SOON_HOJO",
      "ID_SHARED_JB",
      "ID_LATE",
      "ID_NULL_DATES",
    ]);

    const partialTwoFail = await searchSubsidies(
      { area: "広島", sort: "deadline", order: "ASC", limit: 10 },
      {
        fetchImpl: createKeywordMockFetch({
          failingKeywords: { 事業: "network", 補助: "http503" },
        }),
        nowMs: () => FIXED_NOW,
        disableCache: true,
      }
    );
    expect(partialTwoFail.totalCount).toBe(2);
    expect(partialTwoFail.items.map((x) => x.id)).toEqual(["ID_SOONEST_JOSEI", "ID_LATE"]);

    await expect(
      searchSubsidies(
        { area: "広島" },
        {
          fetchImpl: createKeywordMockFetch({
            failingKeywords: { 事業: "http503", 補助: "network", 助成: "http503" },
          }),
          nowMs: () => FIXED_NOW,
          disableCache: true,
        }
      )
    ).rejects.toBeInstanceOf(JGrantsUpstreamError);
  });

  it("makes only 1 upstream call when an explicit keyword is provided", async () => {
    const searchUrls: string[] = [];
    const searchRes = await searchSubsidies(
      { keyword: "省エネ", area: "広島" },
      {
        fetchImpl: createKeywordMockFetch({ capturedUrls: searchUrls }),
        nowMs: () => FIXED_NOW,
        disableCache: true,
      }
    );
    expect(searchUrls).toHaveLength(1);
    expect(new URL(searchUrls[0]!).searchParams.get("keyword")).toBe("省エネ");
    expect(searchRes.query.keyword).toBe("省エネ");
    expect(searchRes.query.defaultKeywords).toBeUndefined();
    expect(searchRes.totalCount).toBe(1);

    const closingUrls: string[] = [];
    const closingRes = await listClosingSoon(
      { keyword: "省エネ", area: "広島" },
      {
        fetchImpl: createKeywordMockFetch({ capturedUrls: closingUrls }),
        nowMs: () => FIXED_NOW,
        disableCache: true,
      }
    );
    expect(closingUrls).toHaveLength(1);
    expect(new URL(closingUrls[0]!).searchParams.get("keyword")).toBe("省エネ");
    expect(closingRes.query.keyword).toBe("省エネ");
    expect(closingRes.query.defaultKeywords).toBeUndefined();
    expect(closingRes.totalCount).toBe(1);
  });

  it("sweeps all 3 default keywords in listClosingSoon, excludes expired items, sorts ASC with nulls last, and tolerates partial failure", async () => {
    const urls: string[] = [];
    const res = await listClosingSoon(
      { area: "広島", limit: 10 },
      {
        fetchImpl: createKeywordMockFetch({ capturedUrls: urls }),
        nowMs: () => FIXED_NOW,
        disableCache: true,
      }
    );

    expect(urls).toHaveLength(3);
    expect(urls.map((u) => new URL(u).searchParams.get("keyword"))).toEqual([...DEFAULT_KEYWORDS]);
    expect(res.query.keyword).toBeNull();
    expect(res.query.defaultKeywords).toEqual([...DEFAULT_KEYWORDS]);
    // ID_EXPIRED is excluded; 5 remaining open/undated unique subsidies sorted nearest deadline first
    expect(res.totalCount).toBe(5);
    expect(res.items.map((x) => x.id)).toEqual([
      "ID_SOONEST_JOSEI",
      "ID_SOON_HOJO",
      "ID_SHARED_JB",
      "ID_LATE",
      "ID_NULL_DATES",
    ]);

    const partial = await listClosingSoon(
      { area: "広島", limit: 10 },
      {
        fetchImpl: createKeywordMockFetch({ failingKeywords: { 補助: "network" } }),
        nowMs: () => FIXED_NOW,
        disableCache: true,
      }
    );
    expect(partial.totalCount).toBe(4);
    expect(partial.items.map((x) => x.id)).toEqual([
      "ID_SOONEST_JOSEI",
      "ID_SHARED_JB",
      "ID_LATE",
      "ID_NULL_DATES",
    ]);
  });
});

describe("upstream 404 handling and malformed JSON/row resilience", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps upstream HTTP 404 to null in getSubsidyById without masking HTTP 500/503", async () => {
    const fetch404 = (async () => new Response("Not Found", { status: 404 })) as typeof fetch;
    const missing = await getSubsidyById("a0WJ200000MISSING", 4000, {
      fetchImpl: fetch404,
      nowMs: () => FIXED_NOW,
      disableCache: true,
    });
    expect(missing).toBeNull();

    const fetch503 = (async () => new Response("Unavailable", { status: 503 })) as typeof fetch;
    await expect(
      getSubsidyById("a0WJ200000MISSING", 4000, {
        fetchImpl: fetch503,
        nowMs: () => FIXED_NOW,
        disableCache: true,
      })
    ).rejects.toMatchObject({ status: 503 });
  });

  it("rejects non-object JSON payloads with 502 and never writes them to Edge Cache", async () => {
    const putMock = vi.fn(async () => undefined);
    const matchMock = vi.fn(async () => undefined);
    vi.stubGlobal("caches", { default: { match: matchMock, put: putMock } });

    for (const payload of ["null", "[]", '"unexpected"']) {
      const fetchBad = (async () =>
        new Response(payload, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })) as typeof fetch;

      await expect(
        searchSubsidies({ keyword: "省エネ" }, { fetchImpl: fetchBad, nowMs: () => FIXED_NOW })
      ).rejects.toMatchObject({ name: "JGrantsUpstreamError", status: 502 });

      await expect(
        getSubsidyById("a0WJ200000TEST0001", 4000, { fetchImpl: fetchBad, nowMs: () => FIXED_NOW })
      ).rejects.toMatchObject({ name: "JGrantsUpstreamError", status: 502 });
    }

    expect(putMock).not.toHaveBeenCalled();
  });

  it("skips malformed list entries with non-string ids without throwing TypeError", async () => {
    const fetchMalformedRows = (async () =>
      new Response(
        JSON.stringify({
          metadata: { resultset: { count: 3 } },
          result: [
            null,
            { id: 12345, title: "数値IDレコード" },
            {
              id: "ID_VALID_001",
              title: "正常な補助金",
              target_area_search: "広島県",
              acceptance_end_datetime: "2026-12-25T08:00:00.000Z",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    const searchRes = await searchSubsidies(
      { keyword: "正常" },
      { fetchImpl: fetchMalformedRows, nowMs: () => FIXED_NOW, disableCache: true }
    );
    expect(searchRes.items.map((x) => x.id)).toEqual(["ID_VALID_001"]);

    const closingRes = await listClosingSoon(
      { keyword: "正常" },
      { fetchImpl: fetchMalformedRows, nowMs: () => FIXED_NOW, disableCache: true }
    );
    expect(closingRes.items.map((x) => x.id)).toEqual(["ID_VALID_001"]);
  });
});
