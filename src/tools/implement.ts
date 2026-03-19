
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import { z } from "zod";
import { callCodex } from "../services/codex";
import { CODEX_SYSTEM_PROMPT, buildImplementPrompt } from "../utils/prompts";

export function registerImplementTool(server: McpServer): void {
  // @ts-ignore — TS2589: Zod v3 + MCP SDK ZodRawShapeCompat|AnySchema union causes excessive type depth
  server.registerTool(
    "implement_code",
    {
      title: "Implement Code (GPT Codex)",
      description:
        "Generates production-ready code from a structured implementation plan. " +
        "Powered by GPT Codex. Supply the plan output from generate_plan and optional " +
        "codebase context to get a faithful, high-quality implementation.",
      inputSchema: {
        plan: z
          .string()
          .describe(
            "The implementation plan (ideally JSON from generate_plan, but plain text is also accepted)."
          ),
        codebase_context: z
          .string()
          .optional()
          .describe(
            "Optional excerpt of existing code or file structure to give Codex relevant context."
          ),
      },
    },
    async ({ plan, codebase_context }) => {
      try {
        const prompt = buildImplementPrompt(plan, codebase_context);
        const result = await callCodex(prompt, CODEX_SYSTEM_PROMPT);
        return {
          content: [{ type: "text", text: result }],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [{ type: "text", text: `implement_code failed: ${message}` }],
        };
      }
    }
  );
}
