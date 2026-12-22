import { describe, expect, it } from "vitest";
import { createApp } from "../src/index";
import { SKILL_MD } from "../src/skill";

const FIXED_NOW = Date.parse("2026-12-11T01:00:00.000Z"); // 2026-12-11 10:00 JST

const MOCK_LIST_ITEMS = [
  {
    id: "a0WJ200000LATER001",
    name: "S-00009001",
    title: "デジタル化支援補助金（後期）",
    target_area_search: "全国 / 北海道 / 東京都 / 広島県",
    subsidy_max_limit: 10_000_000,
    acceptance_start_datetime: "2026-04-01T00:00:00.000Z",
    acceptance_end_datetime: "2027-03-31T14:59:00.000Z",
    target_number_of_employees: "従業員数の制約なし",
    institution_name: "テスト振興機構",
  },
  {
    id: "a0WJ200000SOON0002",
    name: "S-00009002",
    title: "東広島市小児科新規開業支援事業補助金",
    target_area_search: "広島県",
    subsidy_max_limit: 150_000_000,
    acceptance_start_datetime: "2026-03-23T01:00:00.000Z",
    acceptance_end_datetime: "2026-12-25T08:00:00.000Z",
    target_number_of_employees: "300名以下",
    institution_name: "東広島市",
  },
  {
    id: "a0WJ200000SOON0002",
    name: "S-00009002",
    title: "東広島市小児科新規開業支援事業補助金（重複レコード）",
    target_area_search: "広島県",
    subsidy_max_limit: 150_000_000,
    acceptance_start_datetime: "2026-03-23T01:00:00.000Z",
    acceptance_end_datetime: "2026-12-25T08:00:00.000Z",
    target_number_of_employees: "300名以下",
    institution_name: "東広島市",
  },
  {
    id: "a0WJ200000PAST0003",
    name: "S-00009003",
    title: "受付終了済みテスト補助金",
    target_area_search: "広島県",
    subsidy_max_limit: 500_000,
    acceptance_start_datetime: "2025-04-01T00:00:00.000Z",
    acceptance_end_datetime: "2026-12-01T08:00:00.000Z",
    target_number_of_employees: "20名以下",
    institution_name: "テスト県",
  },
];

const HUGE_BASE64_SENTINEL = "JVBERi0xLjQKBASE64SENTINEL_" + "X".repeat(50_000);

const MOCK_DETAIL_ITEM = {
  id: "a0WJ200000SOON0002",
  name: "S-00009002",
  title: "東広島市小児科新規開業支援事業補助金",
  subsidy_catch_phrase: "地域医療を支える小児科開業を支援",
  detail:
    "<p><b>■目的</b></p><p>東広島市内での小児科新規開業を支援します。<br>詳細は<a href=\"https://example.jp/guideline\">案内ページ</a>を参照。</p>",
  use_purpose: "設備整備・IT導入をしたい",
  industry: "医療、福祉",
  target_area_search: "広島県",
  target_area_detail: "東広島市",
  target_number_of_employees: "300名以下",
  subsidy_rate: "2/3以内",
  subsidy_max_limit: 150_000_000,
  acceptance_start_datetime: "2026-03-23T01:00Z",
  acceptance_end_datetime: "2026-12-25T08:00Z",
  project_end_deadline: "2027-03-31T14:59Z",
  request_reception_presence: "有",
  is_enable_multiple_request: false,
  front_subsidy_detail_page_url: "https://www.jgrants-portal.go.jp/subsidy/a0WJ200000SOON0002",
  application_guidelines: [{ name: "公募要領.pdf", data: HUGE_BASE64_SENTINEL }],
  outline_of_grant: [{ name: "交付要綱.pdf", data: HUGE_BASE64_SENTINEL }],
  application_form: [{ name: "第1号様式.docx", data: HUGE_BASE64_SENTINEL }],
  institution_name: "東広島市",
};

function createMockFetch(capturedUrls: string[]): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    capturedUrls.push(urlStr);
    const u = new URL(urlStr);

    if (u.pathname === "/exp/v1/public/subsidies") {
      if (u.searchParams.get("keyword") === "見つからないワード") {
        return new Response(
          JSON.stringify({ metadata: { resultset: { count: 0 } }, result: [] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          metadata: { resultset: { count: MOCK_LIST_ITEMS.length } },
          result: MOCK_LIST_ITEMS,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (u.pathname === "/exp/v1/public/subsidies/id/a0WJ200000SOON0002") {
      return new Response(
        JSON.stringify({
          metadata: { resultset: { count: 1 } },
          result: [MOCK_DETAIL_ITEM],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (u.pathname.startsWith("/exp/v1/public/subsidies/id/")) {
      return new Response(
        JSON.stringify({ metadata: { resultset: { count: 0 } }, result: [] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response("Not Found", { status: 404 });
  }) as typeof fetch;
}

describe("REST API endpoints", () => {
  it("serves Japanese HTML docs on GET / and JSON directory with Accept: application/json", async () => {
    const app = createApp({ fetchImpl: createMockFetch([]), nowMs: () => FIXED_NOW, disableCache: true });

    const htmlRes = await app.request("https://hojo.2-38.com/");
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get("content-type")).toContain("text/html");
    const html = await htmlRes.text();
    expect(html).toContain("hojo.2-38.com");
    expect(html).toContain("Skills over MCP (SEP-2640)");
    expect(html).toContain("npx skills add kandotrun/hojo");
    expect(html).toContain("AIエージェントにそのまま貼る導入プロンプト");
    expect(html).toContain("デジタル庁 Jグランツ");

    const jsonRes = await app.request("https://hojo.2-38.com/", {
      headers: { Accept: "application/json" },
    });
    expect(jsonRes.status).toBe(200);
    const dir = (await jsonRes.json()) as Record<string, unknown>;
    expect(dir.service).toBe("hojo.2-38.com");
    expect(dir.extensions).toEqual(["io.modelcontextprotocol/skills"]);
  });

  it("serves /health, /skill.md, /SKILL.md, /.well-known/mcp.json, and open CORS headers", async () => {
    const app = createApp({ fetchImpl: createMockFetch([]), nowMs: () => FIXED_NOW, disableCache: true });

    const healthRes = await app.request("https://hojo.2-38.com/health");
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({
      ok: true,
      service: "hojo.2-38.com",
      upstream: "https://api.jgrants-portal.go.jp/exp",
    });

    const skillLower = await app.request("https://hojo.2-38.com/skill.md");
    expect(skillLower.status).toBe(200);
    expect(skillLower.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await skillLower.text()).toBe(SKILL_MD);

    const skillUpper = await app.request("https://hojo.2-38.com/SKILL.md");
    expect(skillUpper.status).toBe(200);
    expect(await skillUpper.text()).toBe(SKILL_MD);

    const wellKnownRes = await app.request("https://hojo.2-38.com/.well-known/mcp.json");
    expect(wellKnownRes.status).toBe(200);
    const wk = (await wellKnownRes.json()) as Record<string, unknown>;
    expect(wk.endpoint).toBe("https://hojo.2-38.com/mcp");
    expect(wk.transport).toBe("streamable-http");
    expect(wk.auth).toBe("none");
    expect(wk.readOnly).toBe(true);
    expect(wk.extensions).toEqual(["io.modelcontextprotocol/skills"]);
    expect(wk.repository).toBe("https://github.com/kandotrun/hojo");
    expect(wk.skills).toEqual([
      { name: "hojo-mcp", uri: "skill://hojo-mcp/SKILL.md", url: "https://hojo.2-38.com/skill.md" },
    ]);

    const corsRes = await app.request("https://hojo.2-38.com/mcp", {
      method: "OPTIONS",
      headers: {
        Origin: "https://example.com",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type, Mcp-Session-Id, MCP-Protocol-Version",
      },
    });
    expect(corsRes.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("handles GET /v1/subsidies with area normalization, default keyword, sorting, deduplication, and Markdown", async () => {
    const urls: string[] = [];
    const app = createApp({ fetchImpl: createMockFetch(urls), nowMs: () => FIXED_NOW, disableCache: true });

    const res = await app.request(
      "https://hojo.2-38.com/v1/subsidies?area=%E5%BA%83%E5%B3%B6&sort=deadline&limit=2"
    );
    expect(res.status).toBe(200);
    expect(urls).toHaveLength(3);
    expect(urls.map((u) => new URL(u).searchParams.get("keyword"))).toEqual(["事業", "補助", "助成"]);
    expect(urls[0]).toContain("target_area_search=%E5%BA%83%E5%B3%B6%E7%9C%8C");
    expect(urls[0]).toContain("acceptance=1");

    const body = (await res.json()) as {
      totalCount: number;
      query: { keyword: string | null; defaultKeywords?: string[] };
      items: Array<{ id: string; maxLimitFormatted: string }>;
    };
    expect(body.query.keyword).toBeNull();
    expect(body.query.defaultKeywords).toEqual(["事業", "補助", "助成"]);
    expect(body.totalCount).toBe(3);
    expect(body.items).toHaveLength(2);
    // Deduplicated and sorted ASC by acceptance_end_datetime
    expect(body.items[0]?.id).toBe("a0WJ200000PAST0003");
    expect(body.items[1]?.id).toBe("a0WJ200000SOON0002");
    expect(body.items[1]?.maxLimitFormatted).toBe("1億5,000万円");

    const mdRes = await app.request("https://hojo.2-38.com/v1/subsidies?area=%E5%BA%83%E5%B3%B6&format=md");
    expect(mdRes.status).toBe(200);
    expect(mdRes.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const md = await mdRes.text();
    expect(md).toContain("# 補助金検索結果");
    expect(md).toContain("keyword=(広域: 事業/補助/助成)");
    expect(md).toContain("1億5,000万円");

    // Explicit keyword triggers only 1 upstream call and displays keyword="..."
    const beforeExplicit = urls.length;
    const explicitMdRes = await app.request(
      "https://hojo.2-38.com/v1/subsidies?q=%E7%9C%81%E3%82%A8%E3%83%8D&area=%E5%BA%83%E5%B3%B6&format=md"
    );
    expect(explicitMdRes.status).toBe(200);
    expect(urls.length - beforeExplicit).toBe(1);
    const explicitMd = await explicitMdRes.text();
    expect(explicitMd).toContain('keyword="省エネ"');
  });

  it("rejects 1-char keyword with 400 and handles 0-result search cleanly", async () => {
    const app = createApp({ fetchImpl: createMockFetch([]), nowMs: () => FIXED_NOW, disableCache: true });

    const bad = await app.request("https://hojo.2-38.com/v1/subsidies?q=%E3%81%82");
    expect(bad.status).toBe(400);
    const badJson = (await bad.json()) as { message: string };
    expect(badJson.message).toContain("2文字以上");

    const zero = await app.request(
      "https://hojo.2-38.com/v1/subsidies?q=%E8%A6%8B%E3%81%A4%E3%81%8B%E3%82%89%E3%81%AA%E3%81%84%E3%83%AF%E3%83%BC%E3%83%89&format=md"
    );
    expect(zero.status).toBe(200);
    const zeroText = await zero.text();
    expect(zeroText).toContain("該当する補助金が見つかりませんでした");
  });

  it("serves GET /v1/subsidies/:id and .md while completely stripping Base64 attachments", async () => {
    const app = createApp({ fetchImpl: createMockFetch([]), nowMs: () => FIXED_NOW, disableCache: true });

    const jsonRes = await app.request("https://hojo.2-38.com/v1/subsidies/a0WJ200000SOON0002");
    expect(jsonRes.status).toBe(200);
    const rawJson = await jsonRes.text();
    expect(rawJson).not.toContain("BASE64SENTINEL");
    expect(rawJson.length).toBeLessThan(3000);
    const parsed = JSON.parse(rawJson) as {
      subsidy: { attachments: { guidelines: string[]; outline: string[]; forms: string[] } };
    };
    expect(parsed.subsidy.attachments).toEqual({
      guidelines: ["公募要領.pdf"],
      outline: ["交付要綱.pdf"],
      forms: ["第1号様式.docx"],
    });

    const mdRes = await app.request("https://hojo.2-38.com/v1/subsidies/a0WJ200000SOON0002.md");
    expect(mdRes.status).toBe(200);
    expect(mdRes.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const md = await mdRes.text();
    expect(md).toContain("東広島市小児科新規開業支援事業補助金");
    expect(md).toContain("公募要領.pdf");
    expect(md).toContain("Base64除外済");
    expect(md).not.toContain("BASE64SENTINEL");

    const notFound = await app.request("https://hojo.2-38.com/v1/subsidies/a0WJ200000MISSING");
    expect(notFound.status).toBe(404);
  });

  it("excludes expired subsidies and sorts ascending on GET /v1/closing-soon", async () => {
    const app = createApp({ fetchImpl: createMockFetch([]), nowMs: () => FIXED_NOW, disableCache: true });

    const res = await app.request("https://hojo.2-38.com/v1/closing-soon?area=%E5%BA%83%E5%B3%B6");
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      items: Array<{ id: string; remainingDays: number; deadlineDisplay: string }>;
    };
    // Expired item PAST0003 is excluded; SOON0002 comes before LATER001
    expect(data.items.map((x) => x.id)).toEqual(["a0WJ200000SOON0002", "a0WJ200000LATER001"]);
    expect(data.items[0]?.remainingDays).toBe(14);
    expect(data.items[0]?.deadlineDisplay).toContain("残り14日");
  });

  it("returns HTTP 404 and Japanese MCP not-found text when upstream jGrants responds with HTTP 404 for a subsidy ID", async () => {
    const fetch404 = (async () => new Response("Not Found", { status: 404 })) as typeof fetch;
    const app = createApp({ fetchImpl: fetch404, nowMs: () => FIXED_NOW, disableCache: true });

    const restRes = await app.request("https://hojo.2-38.com/v1/subsidies/a0WJ200000UNKNOWN");
    expect(restRes.status).toBe(404);

    const mcpRes = await app.request("https://hojo.2-38.com/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "get_subsidy", arguments: { id: "a0WJ200000UNKNOWN" } },
      }),
    });
    expect(mcpRes.status).toBe(200);
    const body = (await mcpRes.json()) as {
      result: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]?.text).toContain("見つかりませんでした");
  });
});
