


import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp";
import { z } from "zod";
import { callCodex } from "../services/codex";
import { callGemini } from "../services/gemini";
import { callOpus } from "../services/opus";
import { analyzeComplexity } from "../utils/complexity";
import {
    CODEX_SYSTEM_PROMPT,
    GEMINI_SYSTEM_PROMPT,
    OPUS_SYSTEM_PROMPT,
    buildAnalysisPrompt,
    buildImplementPrompt,
    buildPlanPrompt,
} from "../utils/prompts";
import { stateManager } from "../utils/stateManager";

/** A minimal inline plan for low-complexity tasks (skips the Opus call). */
function simplePlan(request: string): string {
  return JSON.stringify(
    {
      steps: [
        `Understand the requirement: ${request}`,
        "Identify the relevant files or modules.",
        "Write the implementation.",
        "Add appropriate error handling and edge-case checks.",
        "Verify the output is correct.",
      ],
      files: ["(to be determined from context)"],
      risks: ["Ensure no regressions in existing behaviour."],
      notes: "Low complexity task — plan generated without Opus.",
    },
    null,
    2
  );
}

interface FullFlowTrace {
  stateId: string;
  complexity: {
    score: number;
    needsClarification: boolean;
    needsPlanning: boolean;
    isJiraTicket: boolean;
    reasons: string[];
  };
  steps: string[];
  clarifications?: string;
  plan?: string;
  implementation: string;
}

export function registerFullFlowTool(server: McpServer): void {
  // @ts-ignore — TS2589: Zod v3 + MCP SDK ZodRawShapeCompat|AnySchema union causes excessive type depth
  server.registerTool(
    "full_flow",
    {
      title: "Full LLM Workflow (Gemini → Opus → Codex)",
      description:
        "Main entry point. Orchestrates the entire multi-LLM pipeline for a given request:\n" +
        "1. Analyses complexity and detects Jira tickets.\n" +
        "2. (Optional) Calls Gemini to surface clarifying questions if the input is ambiguous.\n" +
        "3. Calls Claude Opus to generate a structured implementation plan for complex requests.\n" +
        "4. Calls GPT Codex to implement the plan.\n" +
        "Returns the final code along with a reasoning trace.",
      inputSchema: {
        request: z
          .string()
          .describe("The full user request — a feature description, Jira ticket, or coding task."),
        context: z
          .string()
          .optional()
          .describe("Optional codebase context (file snippets, tech stack, constraints)."),
      },
    },
    async ({ request, context }) => {
      const trace: FullFlowTrace = {
        stateId: "",
        complexity: {
          score: 0,
          needsClarification: false,
          needsPlanning: false,
          isJiraTicket: false,
          reasons: [],
        },
        steps: [],
        implementation: "",
      };

      try {
        // ── Step 1: Complexity analysis ──────────────────────────────────────
        const complexity = analyzeComplexity(request);
        const state = stateManager.create(request, context);
        stateManager.update(state.id, {
          isJiraTicket: complexity.isJiraTicket,
          complexityScore: complexity.score,
        });

        trace.stateId = state.id;
        trace.complexity = complexity;
        trace.steps.push(
          `[1] Complexity score: ${complexity.score}/10 — ` +
            `needsClarification=${complexity.needsClarification}, ` +
            `needsPlanning=${complexity.needsPlanning}, ` +
            `isJiraTicket=${complexity.isJiraTicket}`
        );

        // ── Step 2: Optional Gemini clarification ────────────────────────────
        if (complexity.needsClarification) {
          trace.steps.push("[2] Routing to Gemini for clarification questions…");
          const analysisPrompt = buildAnalysisPrompt(request, context);
          const clarifications = await callGemini(analysisPrompt, GEMINI_SYSTEM_PROMPT);
          trace.clarifications = clarifications;
          stateManager.update(state.id, { clarifications: [clarifications] });
          trace.steps.push("[2] Gemini clarification complete.");
        } else {
          trace.steps.push("[2] Skipped — input is clear enough.");
        }

        // ── Step 3: Planning (Opus) or simple inline plan ────────────────────
        let plan: string;
        if (complexity.needsPlanning) {
          trace.steps.push("[3] Routing to Claude Opus for planning…");
          const planPrompt = buildPlanPrompt(request, context);
          plan = await callOpus(planPrompt, OPUS_SYSTEM_PROMPT);
          trace.steps.push("[3] Claude Opus plan generated.");
        } else {
          plan = simplePlan(request);
          trace.steps.push("[3] Using lightweight inline plan (low complexity).");
        }
        trace.plan = plan;
        stateManager.update(state.id, { plan });

        // ── Step 4: Implementation (Codex) ───────────────────────────────────
        trace.steps.push("[4] Routing to GPT Codex for implementation…");
        const implementPrompt = buildImplementPrompt(plan, context);
        const implementation = await callCodex(implementPrompt, CODEX_SYSTEM_PROMPT);
        trace.implementation = implementation;
        stateManager.update(state.id, { implementation, model: "codex" });
        trace.steps.push("[4] GPT Codex implementation complete.");

        // ── Assemble output ──────────────────────────────────────────────────
        const output = assembleOutput(trace);
        return { content: [{ type: "text", text: output }] };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [{ type: "text", text: `full_flow failed: ${message}` }],
        };
      }
    }
  );
}

function assembleOutput(trace: FullFlowTrace): string {
  const sections: string[] = [];

  sections.push("## 🧠 Multi-LLM Workflow Result");
  sections.push("");
  sections.push("### Reasoning Trace");
  sections.push(trace.steps.map((s) => `- ${s}`).join("\n"));
  sections.push("");
  sections.push(
    `**Complexity:** ${trace.complexity.score}/10 | ` +
      `Jira: ${trace.complexity.isJiraTicket} | ` +
      `Reasons: ${trace.complexity.reasons.join("; ") || "none"}`
  );

  if (trace.clarifications) {
    sections.push("");
    sections.push("### 🟡 Gemini — Clarifying Questions");
    sections.push(trace.clarifications);
  }

  if (trace.plan) {
    sections.push("");
    sections.push("### 🟣 Claude Opus — Implementation Plan");
    sections.push("```json");
    sections.push(trace.plan);
    sections.push("```");
  }

  sections.push("");
  sections.push("### 🔵 GPT Codex — Implementation");
  sections.push(trace.implementation);

  return sections.join("\n");
}
