import {
  DEFAULT_MAX_CHARS,
  formatSubsidyDetailMarkdown,
  formatSubsidyListMarkdown,
} from "./format";
import {
  DEFAULT_LIMIT,
  type JGrantsClientOptions,
  JGrantsInputError,
  JGrantsUpstreamError,
  getSubsidyById,
  listClosingSoon,
  searchSubsidies,
} from "./jgrants";
import {
  SKILL_DESCRIPTION,
  SKILL_MD,
  SKILL_NAME,
  SKILL_TTL_MS,
  SKILL_URI,
  SKILL_URL,
  getSkillDetail,
  getSkillIntegrity,
  getSkillSummary,
} from "./skill";

export const MCP_PROTOCOL_VERSION = "2025-03-26";
export const MCP_SERVER_NAME = "hojo";
export const MCP_SERVER_VERSION = "1.0.0";
export const MCP_ENDPOINT_URL = "https://hojo.2-38.com/mcp";
export const SKILLS_EXTENSION_ID = "io.modelcontextprotocol/skills";

export const MCP_INSTRUCTIONS =
  "Read skill://hojo-mcp/SKILL.md for usage tips. Use search_subsidies or list_closing_soon to find Japanese subsidies, then get_subsidy(id) for cleaned details.";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    readOnlyHint: true;
    openWorldHint: true;
  };
}

export const MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: "search_subsidies",
    description:
      "Search Japanese subsidies via jGrants (default open). Returns compact Markdown with ID, limit, area, JST deadline.",
    inputSchema: {
      type: "object",
      properties: {
        keyword: { type: "string", description: ">=2 chars (omit: 事業/補助/助成)" },
        area: { type: "string", description: "Prefecture or 全国" },
        acceptance: { type: "string", enum: ["open", "all"], default: "open" },
        use_purpose: { type: "string" },
        employees: { type: "string" },
        sort: { type: "string", enum: ["deadline", "created", "start"], default: "created" },
        limit: { type: "integer", minimum: 1, maximum: 30, default: DEFAULT_LIMIT },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "get_subsidy",
    description:
      "Get cleaned Markdown detail for a subsidy ID (rate, limit, JST dates, URL, attachment names without Base64).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Subsidy ID" },
        max_chars: { type: "integer", minimum: 200, maximum: 15000, default: DEFAULT_MAX_CHARS },
      },
      required: ["id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "list_closing_soon",
    description: "List open Japanese subsidies by nearest JST deadline with remaining days.",
    inputSchema: {
      type: "object",
      properties: {
        area: { type: "string", description: "Prefecture or 全国" },
        keyword: { type: "string", description: ">=2 chars" },
        limit: { type: "integer", minimum: 1, maximum: 30, default: DEFAULT_LIMIT },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
] as const;

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

interface JsonRpcSuccess {
  jsonrpc: "2.0";
  id: string | number | null;
  result: unknown;
}

interface JsonRpcFailure {
  jsonrpc: "2.0";
  id: string | number | null;
  error: {
    code: number;
    message: string;
    data?: unknown;
  };
}

type JsonRpcResponse = JsonRpcSuccess | JsonRpcFailure;

function ok(id: string | number | null, result: unknown): JsonRpcSuccess {
  return { jsonrpc: "2.0", id, result };
}

function err(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown
): JsonRpcFailure {
  return {
    jsonrpc: "2.0",
    id,
    error: data === undefined ? { code, message } : { code, message, data },
  };
}

function asString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined;
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function textResult(text: string, isError = false): Record<string, unknown> {
  return isError
    ? { content: [{ type: "text", text }], isError: true }
    : { content: [{ type: "text", text }] };
}

async function handleToolCall(
  name: string,
  args: Record<string, unknown>,
  clientOptions: JGrantsClientOptions
): Promise<Record<string, unknown>> {
  try {
    switch (name) {
      case "search_subsidies": {
        const acceptanceRaw = asString(args.acceptance);
        const acceptance = acceptanceRaw === "all" ? "all" : "open";
        const sortRaw = asString(args.sort);
        const sort =
          sortRaw === "deadline" || sortRaw === "start" || sortRaw === "created"
            ? sortRaw
            : "created";

        const result = await searchSubsidies(
          {
            keyword: asString(args.keyword),
            area: asString(args.area),
            acceptance,
            usePurpose: asString(args.use_purpose),
            employees: asString(args.employees),
            sort,
            limit: asNumber(args.limit),
          },
          clientOptions
        );

        const md = formatSubsidyListMarkdown(result.items, {
          heading: "補助金検索結果",
          totalCount: result.totalCount,
          keyword: result.query.keyword,
          defaultKeywords: result.query.defaultKeywords,
          area: result.query.area,
          acceptance: result.query.acceptance,
          sort: result.query.sort,
        });
        return textResult(md);
      }

      case "get_subsidy": {
        const id = asString(args.id);
        if (!id) {
          return textResult("エラー: `id` を指定してください（例: `search_subsidies` の結果から取得したID）。", true);
        }
        const detail = await getSubsidyById(id, asNumber(args.max_chars), clientOptions);
        if (!detail) {
          return textResult(`ID \`${id}\` に一致する補助金は見つかりませんでした。`, true);
        }
        return textResult(formatSubsidyDetailMarkdown(detail));
      }

      case "list_closing_soon": {
        const result = await listClosingSoon(
          {
            area: asString(args.area),
            keyword: asString(args.keyword),
            limit: asNumber(args.limit),
          },
          clientOptions
        );

        const md = formatSubsidyListMarkdown(result.items, {
          heading: "締切間近の補助金（募集中）",
          totalCount: result.totalCount,
          keyword: result.query.keyword,
          defaultKeywords: result.query.defaultKeywords,
          area: result.query.area,
          acceptance: "open",
          sort: "deadline",
        });
        return textResult(md);
      }

      default:
        return textResult(`未知のツールです: ${name}`, true);
    }
  } catch (error) {
    if (error instanceof JGrantsInputError || error instanceof JGrantsUpstreamError) {
      return textResult(`エラー: ${error.message}`, true);
    }
    return textResult(
      `エラー: ${error instanceof Error ? error.message : String(error)}`,
      true
    );
  }
}

async function handleSingleRpc(
  req: JsonRpcRequest,
  clientOptions: JGrantsClientOptions
): Promise<JsonRpcResponse | null> {
  if (req?.id != null && typeof req.id !== "string" && typeof req.id !== "number") {
    return err(null, -32600, "Invalid Request: invalid id");
  }
  if (!req || typeof req !== "object" || req.jsonrpc !== "2.0" || typeof req.method !== "string") {
    return err(req?.id ?? null, -32600, "Invalid Request");
  }

  const isNotification = req.id === undefined;
  const id = req.id ?? null;
  const params = req.params && typeof req.params === "object" ? req.params : {};

  if (req.method.startsWith("notifications/")) {
    return isNotification ? null : ok(id, {});
  }

  switch (req.method) {
    case "initialize": {
      const requestedVersion = asString(params.protocolVersion);
      const protocolVersion =
        requestedVersion && /^\d{4}-\d{2}-\d{2}$/.test(requestedVersion)
          ? requestedVersion
          : MCP_PROTOCOL_VERSION;
      return ok(id, {
        protocolVersion,
        capabilities: {
          tools: {},
          resources: {},
          extensions: {
            [SKILLS_EXTENSION_ID]: {},
          },
        },
        serverInfo: {
          name: MCP_SERVER_NAME,
          version: MCP_SERVER_VERSION,
        },
        instructions: MCP_INSTRUCTIONS,
      });
    }

    case "ping":
      return ok(id, {});

    case "server/discover": {
      const skill = await getSkillSummary();
      return ok(id, {
        serverInfo: {
          name: MCP_SERVER_NAME,
          version: MCP_SERVER_VERSION,
        },
        endpoint: MCP_ENDPOINT_URL,
        transport: "streamable-http",
        auth: "none",
        readOnly: true,
        capabilities: {
          tools: {},
          resources: {},
          extensions: {
            [SKILLS_EXTENSION_ID]: {},
          },
        },
        resultType: "complete",
        ttlMs: SKILL_TTL_MS,
        cacheScope: "public",
        skills: [skill],
        skillUrl: SKILL_URL,
        tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
      });
    }

    case "tools/list":
      return ok(id, { tools: MCP_TOOLS });

    case "tools/call": {
      const toolName = asString(params.name);
      if (!toolName) {
        return err(id, -32602, "Invalid params: missing tool name");
      }
      const known = MCP_TOOLS.some((t) => t.name === toolName);
      if (!known) {
        return err(id, -32602, `Unknown tool: ${toolName}`);
      }
      const toolArgs =
        params.arguments && typeof params.arguments === "object"
          ? (params.arguments as Record<string, unknown>)
          : {};
      const result = await handleToolCall(toolName, toolArgs, clientOptions);
      return ok(id, result);
    }

    case "skills/list": {
      const skill = await getSkillSummary();
      return ok(id, {
        resultType: "complete",
        ttlMs: SKILL_TTL_MS,
        cacheScope: "public",
        skills: [skill],
      });
    }

    case "skills/get": {
      const name = asString(params.name);
      const uri = asString(params.uri);
      if (name === SKILL_NAME || uri === SKILL_URI) {
        const skill = await getSkillDetail();
        return ok(id, {
          resultType: "complete",
          ttlMs: SKILL_TTL_MS,
          cacheScope: "public",
          skill,
        });
      }
      return err(id, -32002, `Skill not found: ${name ?? uri ?? "(empty)"}`);
    }

    case "resources/list": {
      const { byteLength } = await getSkillIntegrity();
      return ok(id, {
        resources: [
          {
            uri: SKILL_URI,
            name: SKILL_NAME,
            description: SKILL_DESCRIPTION,
            mimeType: "text/markdown",
            size: byteLength,
          },
        ],
      });
    }

    case "resources/read": {
      const uri = asString(params.uri);
      if (uri === SKILL_URI) {
        return ok(id, {
          contents: [
            {
              uri: SKILL_URI,
              mimeType: "text/markdown",
              text: SKILL_MD,
            },
          ],
        });
      }
      return err(id, -32002, `Resource not found: ${uri ?? "(empty)"}`);
    }

    default:
      return isNotification ? null : err(id, -32601, `Method not found: ${req.method}`);
  }
}

export async function handleMcpPost(
  request: Request,
  clientOptions: JGrantsClientOptions = {}
): Promise<Response> {
  const accept = request.headers.get("accept") ?? "";
  // Accept standard application/json, application/json + text/event-stream, */*, or empty
  const acceptsJson =
    accept === "" ||
    accept.includes("*/*") ||
    accept.includes("application/json") ||
    accept.includes("text/event-stream");
  if (!acceptsJson) {
    return new Response(
      JSON.stringify(err(null, -32600, "Unsupported Accept header; expected application/json")),
      {
        status: 406,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify(err(null, -32700, "Parse error: invalid JSON")), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (Array.isArray(body)) {
    if (body.length === 0) {
      return new Response(JSON.stringify(err(null, -32600, "Invalid Request: empty batch")), {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    const results = (
      await Promise.all(
        body.map((item) => handleSingleRpc(item as JsonRpcRequest, clientOptions))
      )
    ).filter((r): r is JsonRpcResponse => r !== null);

    if (results.length === 0) {
      return new Response(null, { status: 202 });
    }
    return new Response(JSON.stringify(results), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
      },
    });
  }

  const result = await handleSingleRpc(body as JsonRpcRequest, clientOptions);
  if (result === null) {
    return new Response(null, { status: 202 });
  }

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
    },
  });
}
