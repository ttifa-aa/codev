import { GoogleGenAI } from "@google/genai";
import { AIError, type AIProvider, type AIRequest } from "./provider";

export class GeminiProvider implements AIProvider {
  private client: GoogleGenAI;

  constructor(apiKey: string, private model: string) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async generate({ system, prompt, jsonSchema }: AIRequest): Promise<string> {
    try {
      const response = await this.client.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          systemInstruction: system,
          ...(jsonSchema
            ? { responseMimeType: "application/json", responseJsonSchema: jsonSchema }
            : {}),
        },
      });
      if (!response.text) throw new AIError("The AI returned an empty reply");
      return response.text;
    } catch (error) {
      if (error instanceof AIError) throw error;
      const status = (error as { status?: number }).status;
      if (status === 429) throw new AIError("AI quota reached. Try again shortly.", 429);
      console.error("Gemini request failed:", error);
      throw new AIError("AI request failed");
    }
  }
}
