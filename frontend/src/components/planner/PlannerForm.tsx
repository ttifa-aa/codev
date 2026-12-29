"use client";
import { useState, type FormEvent } from "react";

export type PlannerFormValues = {
  problemStatement: string;
  techStack: string[];
  teamSize: number;
  deadline: string;
};

const field =
  "mt-1 w-full rounded-md border border-[#508aa8]/50 bg-white p-2 text-[#031927] " +
  "focus:outline-none focus:ring-2 focus:ring-[#508aa8] dark:bg-[#031927] dark:text-white";

export default function PlannerForm({
  onGenerate = async (v) => console.log(v),
}: {
  onGenerate?: (values: PlannerFormValues) => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const techStack = String(data.get("techStack")).split(",").map((s) => s.trim()).filter(Boolean);
    if (!techStack.length) return setError("Add at least one technology.");
    setError("");
    setBusy(true);
    try {
      await onGenerate({
        problemStatement: String(data.get("problemStatement")).trim(),
        techStack,
        teamSize: Number(data.get("teamSize")),
        deadline: String(data.get("deadline")),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate the plan. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-xl space-y-4 text-[#031927] dark:text-[#c8e0f4]">
      <h2 className="text-xl font-semibold">Plan your project</h2>
      <label className="block">
        Problem statement
        <textarea name="problemStatement" required minLength={30} maxLength={5000} rows={6} className={field}
          placeholder="What problem are you solving, and for whom?" />
      </label>
      <label className="block">
        Technology stack (comma separated)
        <input name="techStack" required className={field} placeholder="Next.js, Express, PostgreSQL" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          Team size
          <input name="teamSize" type="number" required min={1} max={10} defaultValue={3} className={field} />
        </label>
        <label className="block">
          Submission deadline
          <input name="deadline" type="date" required className={field}
            onFocus={(e) => { e.currentTarget.min = new Date().toLocaleDateString("en-CA"); }} />
        </label>
      </div>
      {error && <p role="alert" className="text-[#ba1200] dark:text-red-300">{error}</p>}
      <button disabled={busy} className="rounded-md bg-[#ba1200] px-4 py-2 font-medium text-white disabled:opacity-60">
        {busy ? "Generating plan…" : "Generate plan"}
      </button>
    </form>
  );
}