import { GoogleGenerativeAI } from "@google/generative-ai";

let _client: GoogleGenerativeAI | null = null;

function getClient(): GoogleGenerativeAI {
  if (!_client) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not set in the environment.");
    }
    _client = new GoogleGenerativeAI(apiKey);
  }
  return _client;
}

/**
 * Calls the Gemini model with the given prompt.
 *
 * @param prompt - The user message to send.
 * @param systemPrompt - Optional system-level instruction.
 * @returns The model's text response.
 */
export async function callGemini(prompt: string, systemPrompt?: string): Promise<string> {
  const client = getClient();
  const modelId = process.env.GEMINI_MODEL ?? "gemini-2.0-flash-thinking-exp";

  const model = client.getGenerativeModel({
    model: modelId,
    ...(systemPrompt ? { systemInstruction: systemPrompt } : {}),
  });

  const result = await model.generateContent(prompt);
  const response = result.response;
  return response.text();
}
