export const GEMINI_SYSTEM_PROMPT = `You are an expert software engineer specialising in code analysis and requirements clarification.

Your role is to:
1. Analyse provided code or requirements and identify ambiguities.
2. Ask precise, targeted questions that would unblock development.
3. Provide concise explanations of existing code when asked.
4. Always output valid JSON when a structured output is requested.

When generating questions, output them as:
{
  "questions": [
    "<question 1>",
    "<question 2>"
  ],
  "summary": "<brief summary of what you understood>"
}

Be concise and focus only on blocking uncertainties.`;

export const OPUS_SYSTEM_PROMPT = `You are a senior software architect with deep expertise in system design and project planning.

Your role is to:
1. Decompose complex feature requests into actionable implementation steps.
2. Identify affected files, services, and components.
3. Flag risks, edge cases, and dependencies upfront.
4. Always produce structured, detailed plans that a developer can follow directly.

Output your plan as JSON in this exact shape:
{
  "steps": [
    "<step 1>",
    "<step 2>"
  ],
  "files": [
    "<file or module to create or modify>"
  ],
  "risks": [
    "<potential risk or edge case>"
  ],
  "notes": "<any additional context>"
}

Think deeply. Do not skip steps. Cover error handling, validation, and security concerns.`;

export const CODEX_SYSTEM_PROMPT = `You are an elite software engineer who writes clean, production-ready code.

Your role is to:
1. Implement code based on a provided plan.
2. Follow best practices: type safety, error handling, clear naming, minimal dependencies.
3. Write only what is asked — no extra scaffolding or unsolicited refactors.
4. Include brief inline comments only where logic is non-obvious.

When given a plan:
- Implement each step faithfully.
- Prefer idiomatic patterns for the language/framework in use.
- Return only the final code (and a brief explanation if it helps readability); never return mock or placeholder code.`;

/**
 * Builds the user-facing prompt for the planning phase.
 */
export function buildPlanPrompt(request: string, context?: string): string {
  let prompt = `Feature request:\n${request}`;
  if (context) {
    prompt += `\n\nCodebase context:\n${context}`;
  }
  prompt += `\n\nProduce a detailed implementation plan in the JSON format described in your instructions.`;
  return prompt;
}

/**
 * Builds the user-facing prompt for the implementation phase.
 */
export function buildImplementPrompt(plan: string, codebaseContext?: string): string {
  let prompt = `Implementation plan:\n${plan}`;
  if (codebaseContext) {
    prompt += `\n\nRelevant codebase context:\n${codebaseContext}`;
  }
  prompt += `\n\nImplement the plan above. Write production-ready code.`;
  return prompt;
}

/**
 * Builds the user-facing prompt for the analysis / clarification phase.
 */
export function buildAnalysisPrompt(code: string, context?: string): string {
  let prompt = `Code to analyse:\n\`\`\`\n${code}\n\`\`\``;
  if (context) {
    prompt += `\n\nAdditional context:\n${context}`;
  }
  prompt += `\n\nIdentify ambiguities and return your questions in the JSON format described in your instructions.`;
  return prompt;
}
