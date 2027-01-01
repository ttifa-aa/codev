import { useState } from "react";

const RUNNABLE = ["python", "java", "javascript", "typescript"];

interface Result {
  status?: string;
  stdout?: string;
  stderr?: string;
  error?: string;
}

export default function RunPanel({ language, code }: { language: string; code: string }) {
  const [stdin, setStdin] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    setRunning(true);
    setResult(null);
    try {
      const res = await fetch("http://localhost:4000/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, code, stdin }),
      });
      setResult(await res.json());
    } catch {
      setResult({ error: "Could not reach the server" });
    }
    setRunning(false);
  };

  return (
    <div className="flex h-48 shrink-0 gap-2 border-t border-slate-800 p-2 text-xs">
      <div className="flex w-1/3 flex-col gap-2">
        <textarea
          value={stdin}
          onChange={(e) => setStdin(e.target.value)}
          placeholder="Input (stdin)"
          className="flex-1 resize-none rounded bg-slate-900 p-2 font-mono"
        />
        <button
          type="button"
          onClick={run}
          disabled={running || !RUNNABLE.includes(language)}
          className="cursor-pointer rounded bg-green-600 py-1 text-white disabled:cursor-default disabled:opacity-40"
        >
          {running ? "Running…" : "▶ Run"}
        </button>
      </div>
      <pre className="flex-1 overflow-auto rounded bg-slate-900 p-2">
        {result?.status && `Status: ${result.status}\n\n`}
        {result?.stdout}
        <span className="text-red-400">{result?.stderr || result?.error}</span>
      </pre>
    </div>
  );
}