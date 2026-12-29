// C03: the rest of the app depends on this interface, never on a vendor SDK.
export interface AIRequest {
  system: string;
  prompt: string;
  /** When set, the reply must be JSON matching this JSON Schema. */
  jsonSchema?: unknown;
}

export interface AIProvider {
  generate(request: AIRequest): Promise<string>;
}

export class AIError extends Error {
  constructor(message: string, public readonly status = 502) {
    super(message);
  }
}
