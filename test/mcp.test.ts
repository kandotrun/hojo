import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/index";
import { MCP_TOOLS } from "../src/mcp";
import { SKILL_MD, SKILL_NAME, SKILL_URI } from "../src/skill";

const FIXED_NOW = Date.parse("2026-12-11T01:00:00.000Z");

function createMockFetch(): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const u = new URL(urlStr);

    if (u.pathname === "/exp/v1/public/subsidies") {
      if (u.searchParams.get("keyword") === "存在しない補助金") {
        return new Response(
          JSON.stringify({ metadata: { resultset: { count: 0 } }, result: [] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          metadata: { resultset: { count: 1 } },
          result: [
            {
              id: "a0WJ200000TEST0001",
              name: "S-00001234",
              title: "省エネ設備導入補助金",
              target_area_search: "広島県",
              subsidy_max_limit: 5_000_000,
              acceptance_start_datetime: "2026-04-01T00:00:00.000Z",
              acceptance_end_datetime: "2026-12-20T08:00:00.000Z",
              target_number_of_employees: "300名以下",
              institution_name: "広島県",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (u.pathname === "/exp/v1/public/subsidies/id/a0WJ200000TEST0001") {
      return new Response(
        JSON.stringify({
          metadata: { resultset: { count: 1 } },
          result: [
            {
              id: "a0WJ200000TEST0001",
              name: "S-00001234",
              title: "省エネ設備導入補助金",
              subsidy_catch_phrase: "脱炭素設備を最大500万円補助",
              detail: "<p><b>概要</b></p><p>高効率空調の導入を支援します。</p>",
              use_purpose: "設備整備・IT導入をしたい",
              industry: "製造業",
              target_area_search: "広島県",
              target_area_detail: "広島県全域",
              target_number_of_employees: "300名以下",
              subsidy_rate: "1/2",
              subsidy_max_limit: 5_000_000,
              acceptance_start_datetime: "2026-04-01T00:00Z",
              acceptance_end_datetime: "2026-12-20T08:00Z",
              front_subsidy_detail_page_url:
                "https://www.jgrants-portal.go.jp/subsidy/a0WJ200000TEST0001",
              application_guidelines: [
                { name: "公募要領.pdf", data: "SUPER_LARGE_BASE64_" + "Z".repeat(80_000) },
              ],
              outline_of_grant: [],
              application_form: [],
              institution_name: "広島県",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ metadata: { resultset: { count: 0 } }, result: [] }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;
}

async function rpc(
  app: ReturnType<typeof createApp>,
  payload: unknown,
  accept = "application/json, text/event-stream"
) {
  return app.request("https://hojo.2-38.com/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: accept,
    },
    body: JSON.stringify(payload),
  });
}

describe("SEP-2640 Skill byte-for-byte sync and digest integrity", () => {
  it("matches skills/hojo-mcp/SKILL.md byte-for-byte", () => {
    const filePath = resolve(process.cwd(), "skills/hojo-mcp/SKILL.md");
    const diskBytes = readFileSync(filePath);
    const codeBytes = Buffer.from(SKILL_MD, "utf8");
    expect(codeBytes.equals(diskBytes)).toBe(true);
  });

  it("keeps tools/list JSON payload <= 1,800 chars (including JSON-RPC envelope)", () => {
    const serialized = JSON.stringify({ jsonrpc: "2.0", id: 1, result: { tools: MCP_TOOLS } });
    expect(serialized.length).toBeLessThanOrEqual(1800);
  });
});

describe("MCP Streamable HTTP + SEP-2640 protocol", () => {
  const app = createApp({ fetchImpl: createMockFetch(), nowMs: () => FIXED_NOW, disableCache: true });

  it("supports initialize with both Accept headers and declares io.modelcontextprotocol/skills", async () => {
    for (const accept of ["application/json", "application/json, text/event-stream"]) {
      const res = await rpc(
        app,
        {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2025-03-26", clientInfo: { name: "test", version: "1.0" } },
        },
        accept
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        result: {
          capabilities: { tools: object; resources: object; extensions: Record<string, object> };
          instructions: string;
        };
      };
      expect(body.result.capabilities.tools).toEqual({});
      expect(body.result.capabilities.resources).toEqual({});
      expect(body.result.capabilities.extensions["io.modelcontextprotocol/skills"]).toEqual({});
      expect(body.result.instructions).toContain(SKILL_URI);
      expect(body.result.instructions).not.toContain("\n");
    }

    const notif = await rpc(app, { jsonrpc: "2.0", method: "notifications/initialized" });
    expect(notif.status).toBe(202);
  });

  it("implements server/discover, skills/list, skills/get, resources/list, resources/read with exact SHA-256", async () => {
    const expectedHex = createHash("sha256").update(Buffer.from(SKILL_MD, "utf8")).digest("hex");
    const expectedDigest = `sha256:${expectedHex}`;
    const expectedByteLength = Buffer.byteLength(SKILL_MD, "utf8");

    const discoverRes = await rpc(app, { jsonrpc: "2.0", id: 2, method: "server/discover" });
    expect(discoverRes.status).toBe(200);
    const discover = (await discoverRes.json()) as {
      result: { skills: Array<{ digest: string; byteLength: number }>; cacheScope: string };
    };
    expect(discover.result.cacheScope).toBe("public");
    expect(discover.result.skills[0]?.digest).toBe(expectedDigest);
    expect(discover.result.skills[0]?.byteLength).toBe(expectedByteLength);

    const listRes = await rpc(app, { jsonrpc: "2.0", id: 3, method: "skills/list" });
    const list = (await listRes.json()) as {
      result: {
        resultType: string;
        ttlMs: number;
        cacheScope: string;
        skills: Array<{ name: string; uri: string; digest: string; byteLength: number }>;
      };
    };
    expect(list.result.resultType).toBe("complete");
    expect(list.result.ttlMs).toBeGreaterThan(0);
    expect(list.result.cacheScope).toBe("public");
    expect(list.result.skills[0]).toMatchObject({
      name: SKILL_NAME,
      uri: SKILL_URI,
      digest: expectedDigest,
      byteLength: expectedByteLength,
    });

    const getRes = await rpc(app, {
      jsonrpc: "2.0",
      id: 4,
      method: "skills/get",
      params: { name: SKILL_NAME },
    });
    const getBody = (await getRes.json()) as {
      result: { resultType: string; skill: { content: string; digest: string } };
    };
    expect(getBody.result.resultType).toBe("complete");
    expect(getBody.result.skill.content).toBe(SKILL_MD);
    expect(getBody.result.skill.digest).toBe(expectedDigest);

    const missingSkillRes = await rpc(app, {
      jsonrpc: "2.0",
      id: 5,
      method: "skills/get",
      params: { name: "no-such-skill" },
    });
    const missingSkill = (await missingSkillRes.json()) as { error: { code: number } };
    expect(missingSkill.error.code).toBe(-32002);

    const resListRes = await rpc(app, { jsonrpc: "2.0", id: 6, method: "resources/list" });
    const resList = (await resListRes.json()) as {
      result: { resources: Array<{ uri: string; size: number }> };
    };
    expect(resList.result.resources[0]?.uri).toBe(SKILL_URI);
    expect(resList.result.resources[0]?.size).toBe(expectedByteLength);

    const resReadRes = await rpc(app, {
      jsonrpc: "2.0",
      id: 7,
      method: "resources/read",
      params: { uri: SKILL_URI },
    });
    const resRead = (await resReadRes.json()) as {
      result: { contents: Array<{ uri: string; text: string }> };
    };
    expect(resRead.result.contents[0]?.text).toBe(SKILL_MD);

    const missingRes = await rpc(app, {
      jsonrpc: "2.0",
      id: 8,
      method: "resources/read",
      params: { uri: "skill://unknown/SKILL.md" },
    });
    const missingResBody = (await missingRes.json()) as { error: { code: number } };
    expect(missingResBody.error.code).toBe(-32002);
  });

  it("executes all 3 read-only tools returning compact Markdown without structuredContent or Base64", async () => {
    const toolsListRes = await rpc(app, { jsonrpc: "2.0", id: 10, method: "tools/list" });
    const toolsListBody = (await toolsListRes.json()) as {
      result: { tools: Array<{ name: string; annotations: { readOnlyHint: boolean } }> };
    };
    expect(toolsListBody.result.tools.map((t) => t.name)).toEqual([
      "search_subsidies",
      "get_subsidy",
      "list_closing_soon",
    ]);
    for (const t of toolsListBody.result.tools) {
      expect(t.annotations.readOnlyHint).toBe(true);
    }

    // 1. search_subsidies
    const searchRes = await rpc(app, {
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: { name: "search_subsidies", arguments: { area: "広島", keyword: "省エネ" } },
    });
    const searchBody = (await searchRes.json()) as {
      result: { content: Array<{ type: string; text: string }>; structuredContent?: unknown };
    };
    expect(searchBody.result.structuredContent).toBeUndefined();
    expect(searchBody.result.content[0]?.text).toContain('keyword="省エネ"');
    expect(searchBody.result.content[0]?.text).toContain("省エネ設備導入補助金");
    expect(searchBody.result.content[0]?.text).toContain("500万円");
    expect(searchBody.result.content[0]?.text).toContain("残り9日");

    // 2. get_subsidy
    const detailRes = await rpc(app, {
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: { name: "get_subsidy", arguments: { id: "a0WJ200000TEST0001" } },
    });
    const detailBody = (await detailRes.json()) as {
      result: { content: Array<{ type: string; text: string }>; structuredContent?: unknown };
    };
    expect(detailBody.result.structuredContent).toBeUndefined();
    const detailText = detailBody.result.content[0]?.text ?? "";
    expect(detailText).toContain("脱炭素設備を最大500万円補助");
    expect(detailText).toContain("公募要領.pdf");
    expect(detailText).not.toContain("SUPER_LARGE_BASE64");

    // 3. list_closing_soon
    const closingRes = await rpc(app, {
      jsonrpc: "2.0",
      id: 13,
      method: "tools/call",
      params: { name: "list_closing_soon", arguments: { area: "広島", limit: 5 } },
    });
    const closingBody = (await closingRes.json()) as {
      result: { content: Array<{ type: string; text: string }>; structuredContent?: unknown };
    };
    expect(closingBody.result.structuredContent).toBeUndefined();
    expect(closingBody.result.content[0]?.text).toContain("締切間近の補助金");
    expect(closingBody.result.content[0]?.text).toContain("keyword=(広域: 事業/補助/助成)");
    expect(closingBody.result.content[0]?.text).toContain("2026-12-20 17:00 JST（残り9日）");

    // 4. 0-result and 1-char error handling
    const zeroRes = await rpc(app, {
      jsonrpc: "2.0",
      id: 14,
      method: "tools/call",
      params: { name: "search_subsidies", arguments: { keyword: "存在しない補助金" } },
    });
    const zeroBody = (await zeroRes.json()) as {
      result: { content: Array<{ text: string }> };
    };
    expect(zeroBody.result.content[0]?.text).toContain("該当する補助金が見つかりませんでした");

    const oneCharRes = await rpc(app, {
      jsonrpc: "2.0",
      id: 15,
      method: "tools/call",
      params: { name: "search_subsidies", arguments: { keyword: "あ" } },
    });
    const oneCharBody = (await oneCharRes.json()) as {
      result: { isError: boolean; content: Array<{ text: string }> };
    };
    expect(oneCharBody.result.isError).toBe(true);
    expect(oneCharBody.result.content[0]?.text).toContain("2文字以上");
  });
});
