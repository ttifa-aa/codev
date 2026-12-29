import type { AIProvider } from "./provider";

/** Lets you build and test without spending quota. */
export class MockProvider implements AIProvider {
  async generate(): Promise<string> {
    return JSON.stringify({
      summary: "Mock plan",
      tasks: [
        { key: "T1", title: "Set up repository", description: "Initial setup", estimatedDays: 1,
          dependsOn: [], suggestedMember: 1, subtasks: [] },
      ],
      milestones: [{ title: "Foundation", dueDate: "2000-01-01", taskKeys: ["T1"] }],
    });
  }
}
