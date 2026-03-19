export interface ComplexityResult {
  score: number; // 0–10
  needsClarification: boolean;
  needsPlanning: boolean;
  isJiraTicket: boolean;
  reasons: string[];
}

const PLANNING_KEYWORDS = [
  "architecture",
  "design",
  "system",
  "refactor",
  "migration",
  "integration",
  "microservice",
  "scalab",
  "infrastructure",
  "pipeline",
];

const CLARIFICATION_KEYWORDS = [
  "what is",
  "explain",
  "understand",
  "what does",
  "how does",
  "clarif",
  "question",
  "meaning",
];

const JIRA_PATTERN = /\b[A-Z][A-Z0-9]+-\d+\b/;

/**
 * Analyses an input string and produces a complexity score + routing hints.
 */
export function analyzeComplexity(input: string): ComplexityResult {
  const lower = input.toLowerCase();
  let score = 2; // baseline
  const reasons: string[] = [];

  // --- Length heuristic ---
  if (input.length > 1000) {
    score += 3;
    reasons.push("Very long input (>1000 chars)");
  } else if (input.length > 500) {
    score += 2;
    reasons.push("Long input (>500 chars)");
  }

  // --- Planning keywords ---
  const planningHits = PLANNING_KEYWORDS.filter((kw) => lower.includes(kw));
  if (planningHits.length > 0) {
    score += Math.min(planningHits.length * 1.5, 4);
    reasons.push(`Planning keywords: ${planningHits.join(", ")}`);
  }

  // --- Clarification keywords ---
  const clarHits = CLARIFICATION_KEYWORDS.filter((kw) => lower.includes(kw));
  const needsClarification = clarHits.length > 0;
  if (needsClarification) {
    reasons.push(`Clarification keywords: ${clarHits.join(", ")}`);
  }

  // --- Jira ticket ---
  const isJiraTicket = JIRA_PATTERN.test(input);
  if (isJiraTicket) {
    score += 3;
    reasons.push("Contains Jira ticket reference");
  }

  // --- Clamp ---
  score = Math.min(Math.round(score), 10);

  const needsPlanning = score >= 5 || isJiraTicket;

  return { score, needsClarification, needsPlanning, isJiraTicket, reasons };
}
