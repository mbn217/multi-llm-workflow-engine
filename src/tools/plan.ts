


import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import { z } from "zod";
import { callOpus } from "../services/opus";
import { OPUS_SYSTEM_PROMPT, buildPlanPrompt } from "../utils/prompts";

export function registerPlanTool(server: McpServer): void {
  // @ts-ignore — TS2589: Zod v3 + MCP SDK ZodRawShapeCompat|AnySchema union causes excessive type depth
  server.registerTool(
    "generate_plan",
    {
      title: "Generate Implementation Plan (Claude Opus)",
      description:
        "Produces a structured, step-by-step implementation plan for a feature request or Jira ticket. " +
        "Powered by Claude Opus in high-reasoning mode. Use this for complex tasks, architecture design, " +
        "multi-file changes, or any input containing a Jira ticket reference (e.g. PROJ-123).",
      inputSchema: {
        request: z
          .string()
          .describe("The feature request, Jira ticket description, or task to plan."),
        context: z
          .string()
          .optional()
          .describe("Optional codebase context (existing files, tech stack, constraints)."),
      },
    },
    async ({ request, context }) => {
      try {
        const prompt = buildPlanPrompt(request, context);
        const result = await callOpus(prompt, OPUS_SYSTEM_PROMPT);
        return {
          content: [{ type: "text", text: result }],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [{ type: "text", text: `generate_plan failed: ${message}` }],
        };
      }
    }
  );
}
