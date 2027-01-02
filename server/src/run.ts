import type { Request, Response } from "express";
import { z } from "zod";

const LANGUAGE_IDS = { python: 113, java: 91, javascript: 102, typescript: 101 } as const;
const MAX_OUTPUT = 10_000;

const runInput = z.object({
  language: z.enum(["python", "java", "javascript", "typescript"]),
  code: z.string().min(1).max(50_000),
  stdin: z.string().max(10_000).default(""),
});

// An error with a message that is safe to show the user
class RunError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const encode = (text: string) => Buffer.from(text).toString("base64");
const decode = (text: string | null) => {
  const plain = text ? Buffer.from(text, "base64").toString() : "";
  return plain.length > MAX_OUTPUT ? `${plain.slice(0, MAX_OUTPUT)}\n… output cut off` : plain;
};

async function judge(path: string, body?: object) {
  const { JUDGE0_URL, JUDGE0_KEY } = process.env;
  if (!JUDGE0_URL || !JUDGE0_KEY) throw new RunError(500, "Code runner is not configured");

  const reply = await fetch(`${JUDGE0_URL}${path}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Auth-Token": JUDGE0_KEY },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  if (reply.status === 429) throw new RunError(429, "Too many runs. Wait a moment and try again.");
  if (reply.status === 401 || reply.status === 403) throw new RunError(502, "The code runner rejected the API key");
  if (!reply.ok) throw new RunError(502, `Code runner is unavailable (${reply.status})`);
  return reply.json();
}

export async function runCode(req: Request, res: Response) {
  const input = runInput.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Nothing to run, or input too large" });
  const { language, code, stdin } = input.data;

  try {
    const { token } = await judge("/submissions?base64_encoded=true", {
      language_id: LANGUAGE_IDS[language],
      source_code: encode(code),
      stdin: encode(stdin),
    });

    for (let attempt = 0; attempt < 30; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const result = await judge(`/submissions/${token}?base64_encoded=true`);
      if (result.status.id <= 2) continue; // still queued or running

      return res.json({
        ok: result.status.id === 3, // 3 = Accepted
        status: result.status.description,
        stdout: decode(result.stdout),
        stderr: [result.compile_output, result.stderr, result.message].map(decode).filter(Boolean).join("\n"),
        time: result.time ?? null,
      });
    }
    throw new RunError(504, "No result after 30 seconds. Try again.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    if (error instanceof RunError) return res.status(error.status).json({ error: error.message });
    if (error instanceof Error && error.name === "TimeoutError") {
      return res.status(504).json({ error: "The code runner took too long to respond" });
    }
    res.status(502).json({ error: "Could not reach the code runner" });
  }
}