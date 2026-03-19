import { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio";
import "dotenv/config";
import express from "express";

import { registerAnalyzeTool } from "./tools/analyze";
import { registerFullFlowTool } from "./tools/fullFlow";
import { registerImplementTool } from "./tools/implement";
import { registerPlanTool } from "./tools/plan";





// ── Logging helper ────────────────────────────────────────────────────────────
// In stdio mode stdout belongs to the MCP protocol — always use stderr for logs.
const log = (...args: unknown[]) => process.stderr.write(`[mcp] ${args.join(" ")}\n`);

// ── Build the MCP server ──────────────────────────────────────────────────────
function buildServer(): McpServer {
  const server = new McpServer(
    { name: "multi-llm-workflow-engine", version: "1.0.0" },
    { capabilities: { logging: {} } }
  );

  registerAnalyzeTool(server);
  registerPlanTool(server);
  registerImplementTool(server);
  registerFullFlowTool(server);

  log("Registered tools: analyze_code, generate_plan, implement_code, full_flow");
  return server;
}

// ── Transport: stdio (default, used by Cursor) ────────────────────────────────
async function startStdio(): Promise<void> {
  const server = buildServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  log("MCP server running on stdio transport.");
}

// ── Transport: HTTP + SSE (remote Cursor or testing) ─────────────────────────
async function startHttp(): Promise<void> {
  const server = buildServer();
  const port = Number(process.env.PORT ?? 3100);

  const app = express();
  app.use(express.json());

  // Map of active SSE transports keyed by session ID.
  const transports = new Map<string, SSEServerTransport>();

  // Cursor connects here to open a persistent SSE channel.
  app.get("/sse", async (_req, res) => {
    log("New SSE connection.");
    const transport = new SSEServerTransport("/messages", res);
    transports.set(transport.sessionId, transport);

    transport.onclose = () => {
      log(`SSE connection closed: ${transport.sessionId}`);
      transports.delete(transport.sessionId);
    };

    await server.connect(transport);
  });

  // Cursor posts tool-call messages here.
  app.post("/messages", async (req, res) => {
    const sessionId = req.query["sessionId"] as string;
    const transport = transports.get(sessionId);

    if (!transport) {
      res.status(404).json({ error: "Session not found." });
      return;
    }

    await transport.handlePostMessage(req, res, req.body);
  });

  app.listen(port, () => {
    log(`MCP server running on HTTP+SSE transport at http://localhost:${port}`);
    log(`  SSE endpoint:  GET  http://localhost:${port}/sse`);
    log(`  Post endpoint: POST http://localhost:${port}/messages?sessionId=<id>`);
  });
}

// ── Entry point ───────────────────────────────────────────────────────────────
const transport = (process.env.MCP_TRANSPORT ?? "stdio").toLowerCase();

if (transport === "http") {
  startHttp().catch((err) => {
    process.stderr.write(`Failed to start HTTP server: ${String(err)}\n`);
    process.exit(1);
  });
} else {
  startStdio().catch((err) => {
    process.stderr.write(`Failed to start stdio server: ${String(err)}\n`);
    process.exit(1);
  });
}
