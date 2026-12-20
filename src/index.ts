import { Hono } from "hono";
import { cors } from "hono/cors";
import { renderDocsHtml } from "./docs";
import {
  DEFAULT_MAX_CHARS,
  formatSubsidyDetailMarkdown,
  formatSubsidyListMarkdown,
} from "./format";
import {
  JGRANTS_BASE_URL,
  type JGrantsClientOptions,
  JGrantsInputError,
  JGrantsUpstreamError,
  type SortField,
  type SortOrder,
  getSubsidyById,
  listClosingSoon,
  searchSubsidies,
} from "./jgrants";
import {
  MCP_ENDPOINT_URL,
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
  MCP_TOOLS,
  SKILLS_EXTENSION_ID,
  handleMcpPost,
} from "./mcp";
import { SKILL_MD, SKILL_NAME, SKILL_URI, SKILL_URL } from "./skill";

const SERVICE_HOST = "hojo.2-38.com";
const REPOSITORY_URL = "https://github.com/kandotrun/hojo";
const SOURCE_ATTRIBUTION = "デジタル庁 Jグランツ (https://www.jgrants-portal.go.jp/)";

function wantsMarkdown(req: Request, formatParam?: string | null): boolean {
  const fmt = formatParam?.trim().toLowerCase();
  if (fmt === "md" || fmt === "markdown") return true;
  if (fmt === "json") return false;
  const accept = req.headers.get("accept") ?? "";
  return accept.includes("text/markdown");
}

function wantsJsonOverHtml(req: Request): boolean {
  const accept = req.headers.get("accept") ?? "";
  return accept.includes("application/json") && !accept.includes("text/html");
}

function parseOptionalInt(value?: string | null): number | undefined {
  if (!value) return undefined;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : undefined;
}

export function createApp(clientOptions: JGrantsClientOptions = {}): Hono {
  const app = new Hono();

  app.use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["GET", "POST", "HEAD", "OPTIONS", "DELETE"],
      allowHeaders: ["Content-Type", "Mcp-Session-Id", "MCP-Protocol-Version"],
      exposeHeaders: ["Mcp-Session-Id", "MCP-Protocol-Version"],
      maxAge: 86400,
    })
  );

  // Root: HTML docs or JSON API directory
  app.get("/", (c) => {
    if (wantsJsonOverHtml(c.req.raw)) {
      return c.json({
        service: SERVICE_HOST,
        name: MCP_SERVER_NAME,
        version: MCP_SERVER_VERSION,
        description:
          "Token-efficient REST API & SEP-2640 compliant read-only MCP server for Japan Digital Agency jGrants Public Subsidy API",
        source: SOURCE_ATTRIBUTION,
        repository: REPOSITORY_URL,
        feedback: {
          url: "https://kan.2-38.com/feedback",
          skillUrl: "https://kan.2-38.com/SKILL.md",
          mcpEndpoint: "https://kan.2-38.com/mcp",
          project: "kandotrun/hojo",
        },
        endpoints: {
          mcp: MCP_ENDPOINT_URL,
          discovery: `https://${SERVICE_HOST}/.well-known/mcp.json`,
          skill: SKILL_URL,
          health: `https://${SERVICE_HOST}/health`,
          subsidies: `https://${SERVICE_HOST}/v1/subsidies`,
          subsidyDetail: `https://${SERVICE_HOST}/v1/subsidies/{id}`,
          closingSoon: `https://${SERVICE_HOST}/v1/closing-soon`,
        },
        extensions: [SKILLS_EXTENSION_ID],
      });
    }
    return c.html(renderDocsHtml());
  });

  // Health
  app.get("/health", (c) => {
    return c.json({
      ok: true,
      service: SERVICE_HOST,
      upstream: JGRANTS_BASE_URL,
    });
  });

  // Skill markdown (single source of truth)
  const serveSkill = (c: { text: (t: string, s?: 200, h?: Record<string, string>) => Response }) =>
    c.text(SKILL_MD, 200, {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    });

  app.get("/skill.md", serveSkill);
  app.get("/SKILL.md", serveSkill);

  // Discovery JSON
  app.get("/.well-known/mcp.json", (c) => {
    return c.json(
      {
        name: MCP_SERVER_NAME,
        version: MCP_SERVER_VERSION,
        endpoint: MCP_ENDPOINT_URL,
        transport: "streamable-http",
        auth: "none",
        readOnly: true,
        extensions: [SKILLS_EXTENSION_ID],
        skills: [
          {
            name: SKILL_NAME,
            uri: SKILL_URI,
            url: SKILL_URL,
          },
        ],
        repository: REPOSITORY_URL,
        tools: MCP_TOOLS.map((t) => ({
          name: t.name,
          description: t.description,
          readOnly: t.annotations.readOnlyHint,
        })),
      },
      200,
      { "Cache-Control": "public, max-age=3600" }
    );
  });

  // REST: Search subsidies
  app.get("/v1/subsidies", async (c) => {
    const q = c.req.query("q")?.trim() || c.req.query("keyword");
    const area = c.req.query("area");
    const acceptanceParam = c.req.query("acceptance")?.toLowerCase();
    const acceptance = acceptanceParam === "all" ? "all" : "open";
    const usePurpose = c.req.query("usePurpose") ?? c.req.query("use_purpose");
    const industry = c.req.query("industry");
    const employees = c.req.query("employees");
    const sortRaw = c.req.query("sort")?.toLowerCase();
    const sort: SortField =
      sortRaw === "deadline" || sortRaw === "start" || sortRaw === "created"
        ? sortRaw
        : "created";
    const orderRaw = c.req.query("order")?.toUpperCase();
    const order: SortOrder | undefined =
      orderRaw === "ASC" || orderRaw === "DESC" ? orderRaw : undefined;
    const limit = parseOptionalInt(c.req.query("limit"));

    try {
      const result = await searchSubsidies(
        { keyword: q, area, acceptance, usePurpose, industry, employees, sort, order, limit },
        clientOptions
      );

      if (wantsMarkdown(c.req.raw, c.req.query("format"))) {
        const md = formatSubsidyListMarkdown(result.items, {
          heading: "補助金検索結果",
          totalCount: result.totalCount,
          keyword: result.query.keyword,
          defaultKeywords: result.query.defaultKeywords,
          area: result.query.area,
          acceptance: result.query.acceptance,
          sort: result.query.sort,
        });
        return c.text(md, 200, { "Content-Type": "text/markdown; charset=utf-8" });
      }

      return c.json({
        source: SOURCE_ATTRIBUTION,
        ...result,
      });
    } catch (error) {
      return handleRestError(c, error);
    }
  });

  // REST: Single subsidy detail (supports :id and :id.md)
  app.get("/v1/subsidies/:id", async (c) => {
    const rawId = c.req.param("id");
    const isMdSuffix = rawId.endsWith(".md");
    const id = isMdSuffix ? rawId.slice(0, -3) : rawId;
    const maxChars =
      parseOptionalInt(c.req.query("maxChars") ?? c.req.query("max_chars")) ?? DEFAULT_MAX_CHARS;

    try {
      const detail = await getSubsidyById(id, maxChars, clientOptions);
      if (!detail) {
        return c.json({ error: "Not found", message: `補助金 ID "${id}" は見つかりませんでした。` }, 404);
      }

      if (isMdSuffix || wantsMarkdown(c.req.raw, c.req.query("format"))) {
        return c.text(formatSubsidyDetailMarkdown(detail), 200, {
          "Content-Type": "text/markdown; charset=utf-8",
        });
      }

      return c.json({
        source: SOURCE_ATTRIBUTION,
        subsidy: detail,
      });
    } catch (error) {
      return handleRestError(c, error);
    }
  });

  // REST: Closing soon
  app.get("/v1/closing-soon", async (c) => {
    const area = c.req.query("area");
    const q = c.req.query("q")?.trim() || c.req.query("keyword");
    const limit = parseOptionalInt(c.req.query("limit"));

    try {
      const result = await listClosingSoon({ area, keyword: q, limit }, clientOptions);

      if (wantsMarkdown(c.req.raw, c.req.query("format"))) {
        const md = formatSubsidyListMarkdown(result.items, {
          heading: "締切間近の補助金（募集中）",
          totalCount: result.totalCount,
          keyword: result.query.keyword,
          defaultKeywords: result.query.defaultKeywords,
          area: result.query.area,
          acceptance: "open",
          sort: "deadline",
        });
        return c.text(md, 200, { "Content-Type": "text/markdown; charset=utf-8" });
      }

      return c.json({
        source: SOURCE_ATTRIBUTION,
        ...result,
      });
    } catch (error) {
      return handleRestError(c, error);
    }
  });

  // MCP Streamable HTTP endpoint
  app.post("/mcp", async (c) => {
    return handleMcpPost(c.req.raw, clientOptions);
  });

  app.get("/mcp", (c) => {
    return c.json(
      {
        error: "Method Not Allowed",
        message: "Use POST /mcp for stateless Streamable HTTP MCP JSON-RPC 2.0 requests.",
        discovery: `https://${SERVICE_HOST}/.well-known/mcp.json`,
      },
      405,
      { Allow: "POST, OPTIONS" }
    );
  });

  app.delete("/mcp", (c) => {
    return c.json(
      {
        ok: true,
        message: "Stateless MCP server; no active session to terminate.",
      },
      200
    );
  });

  app.notFound((c) => {
    return c.json(
      {
        error: "Not Found",
        message: `Endpoint not found: ${c.req.path}`,
        docs: `https://${SERVICE_HOST}/`,
      },
      404
    );
  });

  return app;
}

function handleRestError(
  c: { json: (body: unknown, status?: 400 | 502 | 503 | 500) => Response },
  error: unknown
): Response {
  if (error instanceof JGrantsInputError) {
    return c.json({ error: "Bad Request", message: error.message }, 400);
  }
  if (error instanceof JGrantsUpstreamError) {
    const status = error.status === 503 ? 503 : 502;
    return c.json({ error: "Upstream Error", message: error.message }, status);
  }
  return c.json(
    {
      error: "Internal Server Error",
      message: error instanceof Error ? error.message : String(error),
    },
    500
  );
}

const app = createApp();
export default app;
