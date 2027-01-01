import type { Request, Response } from "express";
import { z } from "zod";

const LANGUAGE_IDS = { python: 113, java: 91, javascript: 102, typescript: 101 } as const;

const runInput = z.object({
  language: z.enum(["python", "java", "javascript", "typescript"]),
  code: z.string().min(1).max(50_000),
  stdin: z.string().max(10_000).default(""),
});

const encode = (text: string) => Buffer.from(text).toString("base64");
const decode = (text: string | null) => (text ? Buffer.from(text, "base64").toString() : "");

// Calls the code execution service and returns its JSON reply
async function judge(path: string, body?: object) {
  const reply = await fetch(`${process.env.JUDGE0_URL}${path}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Auth-Token": process.env.JUDGE0_KEY ?? "" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  if (!reply.ok) throw new Error(`Code runner replied ${reply.status}`);
  return reply.json();
}

export async function runCode(req: Request, res: Response) {
  const input = runInput.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Nothing to run, or input too large" });
  const { language, code, stdin } = input.data;

  try {
    // 1. Submit the code and get a ticket (token)
    const { token } = await judge("/submissions?base64_encoded=true", {
      language_id: LANGUAGE_IDS[language],
      source_code: encode(code),
      stdin: encode(stdin),
    });

    // 2. Check every second until it finishes (status 1 = queued, 2 = running)
    for (let attempt = 0; attempt < 30; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const result = await judge(`/submissions/${token}?base64_encoded=true`);
      if (result.status.id <= 2) continue;

      return res.json({
        status: result.status.description,
        stdout: decode(result.stdout),
        stderr: decode(result.stderr) || decode(result.compile_output) || decode(result.message),
      });
    }
    res.status(504).json({ error: "The run took too long" });
  } catch (error) {
    console.error(error);
    res.status(502).json({ error: "Could not run the code. Try again shortly." });
  }
}