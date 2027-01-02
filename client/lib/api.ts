import type { WorkspaceNode } from "@/types/workspace";
import { currentUser } from "./user";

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
  const res = await fetch(API, { headers: { "x-user-id": currentUser() } });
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

async function request(url: string, method: string, body?: object): Promise<void> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", "x-user-id": currentUser() },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? "Request failed");
  }
}

export const createNode = (name: string, type: "FILE" | "FOLDER", parentId: string | null, content?: string) =>
  request(API, "POST", { name, type, parentId, content });
export const renameNode = (id: string, name: string) => request(`${API}/${id}`, "PATCH", { name });
export const deleteNode = (id: string) => request(`${API}/${id}`, "DELETE");
export const saveContent = (id: string, content: string) =>
  request(`${API}/${id}/content`, "PUT", { content });