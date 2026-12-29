import { GeminiProvider } from "./geminiProvider";
import { MockProvider } from "./mockProvider";
import type { AIProvider } from "./provider";

export function createAIProvider(): AIProvider {
  if (process.env.AI_PROVIDER === "mock") return new MockProvider();
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  return new GeminiProvider(key, process.env.GEMINI_MODEL ?? "gemini-3.8-flash");
}
