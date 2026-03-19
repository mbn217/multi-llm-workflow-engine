import OpenAI from "openai";

let _client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!_client) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is not set in the environment.");
    }
    _client = new OpenAI({ apiKey });
  }
  return _client;
}

/**
 * Calls GPT Codex (OpenAI chat completions) with the given prompt.
 *
 * @param prompt - The user message to send.
 * @param systemPrompt - Optional system-level instruction.
 * @returns The model's text response.
 */
export async function callCodex(prompt: string, systemPrompt?: string): Promise<string> {
  const client = getClient();
  const model = process.env.OPENAI_MODEL ?? "gpt-5.2-codex";

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];

  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }
  messages.push({ role: "user", content: prompt });

  const response = await client.chat.completions.create({
    model,
    messages,
    max_tokens: 8192,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("Codex returned no content.");
  }
  return content;
}
