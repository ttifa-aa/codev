// C05: the one definition of what goes into and comes out of the planner.
import { z } from "zod";

export const plannerInputSchema = z.object({
  problemStatement: z.string().trim().min(30).max(5000),
  techStack: z.array(z.string().trim().min(1)).min(1).max(20),
  teamSize: z.number().int().min(1).max(10),
  deadline: z.iso.date(), // YYYY-MM-DD
});

const subtaskSchema = z.object({
  title: z.string(),
  estimatedDays: z.number().positive(),
});

const taskSchema = z.object({
  key: z.string().describe("Unique short id such as T1"),
  title: z.string(),
  description: z.string(),
  estimatedDays: z.number().positive(),
  dependsOn: z.array(z.string()).describe("Keys of tasks that must finish first"),
  suggestedMember: z.number().int().min(1).describe("Member number, from 1 to team size"),
  subtasks: z.array(subtaskSchema),
});

const milestoneSchema = z.object({
  title: z.string(),
  dueDate: z.string().describe("YYYY-MM-DD"),
  taskKeys: z.array(z.string()),
});

export const planSchema = z.object({
  summary: z.string(),
  tasks: z.array(taskSchema).min(1),
  milestones: z.array(milestoneSchema).min(1),
});

export type PlannerInput = z.infer<typeof plannerInputSchema>;
export type ProjectPlan = z.infer<typeof planSchema>;

/** Checks the schema can't express. Returns a list of problems. */
export function checkPlan(plan: ProjectPlan, input: PlannerInput): string[] {
  const errors: string[] = [];
  const tasks = new Map(plan.tasks.map((t) => [t.key, t]));
  if (tasks.size !== plan.tasks.length) errors.push("Duplicate task keys");

  for (const t of plan.tasks) {
    if (t.suggestedMember > input.teamSize) errors.push(`${t.key}: member out of range`);
    for (const d of t.dependsOn) if (!tasks.has(d)) errors.push(`${t.key}: unknown dependency ${d}`);
  }
  for (const m of plan.milestones) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.dueDate) || m.dueDate > input.deadline)
      errors.push(`${m.title}: bad or late due date`);
    for (const k of m.taskKeys) if (!tasks.has(k)) errors.push(`${m.title}: unknown task ${k}`);
  }

  const done = new Set<string>();
  const visiting = new Set<string>();
  const hasCycle = (key: string): boolean => {
    if (done.has(key)) return false;
    if (visiting.has(key)) return true;
    visiting.add(key);
    const cyclic = (tasks.get(key)?.dependsOn ?? []).some(hasCycle);
    visiting.delete(key);
    done.add(key);
    return cyclic;
  };
  if ([...tasks.keys()].some(hasCycle)) errors.push("Circular task dependency");

  return errors;
}
