import { useRef, useState } from "react";

const RUNNABLE = ["python", "java", "javascript", "typescript"];

interface Result {
  ok?: boolean;
  status?: string;
  stdout?: string;
  stderr?: string;
  time?: string | null;
  error?: string;
}

export default function RunPanel({ language, code }: { language: string; code: string }) {
  const [stdin, setStdin] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [running, setRunning] = useState(false);
  const controller = useRef<AbortController | null>(null);

  const run = async () => {
    setRunning(true);
    setResult(null);
    controller.current = new AbortController();
    try {
      const res = await fetch("http://localhost:4000/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, code, stdin }),
        signal: controller.current.signal,
      });
      setResult(await res.json());
    } catch {
      const cancelled = controller.current.signal.aborted;
      setResult({ error: cancelled ? "Cancelled" : "Could not reach the server" });
    }
    setRunning(false);
  };

  const noOutput = result?.status && !result.stdout && !result.stderr;

  return (
    <div className="flex h-48 shrink-0 gap-2 border-t border-slate-800 p-2 text-xs">
      <div className="flex w-1/3 flex-col gap-2">
        <textarea
          value={stdin}
          onChange={(e) => setStdin(e.target.value)}
          placeholder="Input (stdin)"
          className="flex-1 resize-none rounded bg-slate-900 p-2 font-mono"
        />
        {running ? (
          <button type="button" onClick={() => controller.current?.abort()} className="cursor-pointer rounded bg-amber-600 py-1 text-white">
            Running… Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={run}
            disabled={!RUNNABLE.includes(language)}
            className="cursor-pointer rounded bg-green-600 py-1 text-white disabled:cursor-default disabled:opacity-40"
          >
            ▶ Run
          </button>
        )}
      </div>
      <pre className="flex-1 overflow-auto whitespace-pre-wrap rounded bg-slate-900 p-2">
        {result?.status && (
          <div className={result.ok ? "text-green-400" : "text-amber-400"}>
            {result.ok ? "Finished" : result.status}
            {result.time && ` (${result.time}s)`}
          </div>
        )}
        {noOutput && <span className="text-slate-500">No output</span>}
        {result?.stdout}
        <span className="text-red-400">{result?.stderr || result?.error}</span>
      </pre>
    </div>
  );
}