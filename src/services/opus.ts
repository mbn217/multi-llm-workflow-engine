

import Anthropic from "@anthropic-ai/sdk";

let _client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!_client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY is not set in the environment.");
    }
    _client = new Anthropic({ apiKey });
  }
  return _client;
}

/**
 * Calls Claude Opus with the given prompt.
 *
 * @param prompt - The user message to send.
 * @param systemPrompt - Optional system-level instruction.
 * @returns The model's text response.
 */
export async function callOpus(prompt: string, systemPrompt?: string): Promise<string> {
  const client = getClient();
  const model = process.env.ANTHROPIC_MODEL ?? "claude-opus-4-6";

  const response = await client.messages.create({
    model,
    max_tokens: 8192,
    ...(systemPrompt ? { system: systemPrompt } : {}),
    messages: [{ role: "user", content: prompt }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Opus returned no text content.");
  }
  return textBlock.text;
}
