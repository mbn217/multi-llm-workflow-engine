


import { callCodex } from "../services/codex";
import { callGemini } from "../services/gemini";
import { callOpus } from "../services/opus";
import { analyzeComplexity } from "../utils/complexity";
import { CODEX_SYSTEM_PROMPT, GEMINI_SYSTEM_PROMPT, OPUS_SYSTEM_PROMPT } from "../utils/prompts";

export type ModelName = "gemini" | "opus" | "codex";

export interface RouteResult {
  model: ModelName;
  result: string;
  complexityScore: number;
}

/**
 * Routes the task to the appropriate LLM based on content analysis.
 *
 * @param input - The raw user input / prompt.
 * @param overrideModel - Force routing to a specific model (bypasses heuristics).
 * @returns The chosen model name and its response.
 */
export async function routeTask(
  input: string,
  overrideModel?: ModelName
): Promise<RouteResult> {
  const complexity = analyzeComplexity(input);
  const model: ModelName = overrideModel ?? selectModel(complexity);

  let result: string;
  switch (model) {
    case "gemini":
      result = await callGemini(input, GEMINI_SYSTEM_PROMPT);
      break;
    case "opus":
      result = await callOpus(input, OPUS_SYSTEM_PROMPT);
      break;
    case "codex":
      result = await callCodex(input, CODEX_SYSTEM_PROMPT);
      break;
    default:
      throw new Error(`Unknown model: ${String(model)}`);
  }

  return { model, result, complexityScore: complexity.score };
}

function selectModel(complexity: ReturnType<typeof analyzeComplexity>): ModelName {
  if (complexity.needsClarification) {
    return "gemini";
  }
  if (complexity.needsPlanning) {
    return "opus";
  }
  return "codex";
}
