import type { WorkspaceNode } from "@/types/workspace";

const API = "http://localhost:4000/api/projects/demo/files";

interface Row {
  id: string;
  name: string;
  type: "FILE" | "FOLDER";
  parentId: string | null;
  content: string;
}

const languages: Record<string, string> = {
  ts: "typescript", tsx: "typescript", js: "javascript",
  py: "python", java: "java", md: "markdown", json: "json",
};

export async function getTree(): Promise<WorkspaceNode[]> {
  const res = await fetch(API);
  if (!res.ok) throw new Error("Could not load files");
  const rows: Row[] = await res.json();

  // Find each folder's children, starting at the root
  const build = (parentId: string | null): WorkspaceNode[] =>
    rows
      .filter((r) => r.parentId === parentId)
      .map(({ id, name, type, content }) =>
        type === "FOLDER"
          ? { id, name, parentId, type: "folder", children: build(id) }
          : { id, name, parentId, type: "file", content,
              language: languages[name.split(".").pop() ?? ""] ?? "plaintext" },
      );

  return build(null);
}