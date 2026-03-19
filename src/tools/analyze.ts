


import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import { z } from "zod";
import { callGemini } from "../services/gemini";
import { GEMINI_SYSTEM_PROMPT, buildAnalysisPrompt } from "../utils/prompts";

export function registerAnalyzeTool(server: McpServer): void {
  // @ts-ignore — TS2589: Zod v3 + MCP SDK ZodRawShapeCompat|AnySchema union causes excessive type depth
  server.registerTool(
    "analyze_code",
    {
      title: "Analyse Code (Gemini)",
      description:
        "Analyses a code snippet or requirement and returns clarifying questions or an explanation. " +
        "Powered by Gemini. Use this when the input is ambiguous, requirements are missing, " +
        "or you need to understand existing code before making changes.",
      inputSchema: {
        code: z.string().describe("The code snippet or requirement text to analyse."),
        context: z
          .string()
          .optional()
          .describe("Optional surrounding context (file path, tech stack, etc.)."),
      },
    },
    async ({ code, context }) => {
      try {
        const prompt = buildAnalysisPrompt(code, context);
        const result = await callGemini(prompt, GEMINI_SYSTEM_PROMPT);
        return {
          content: [{ type: "text", text: result }],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [{ type: "text", text: `analyze_code failed: ${message}` }],
        };
      }
    }
  );
}
