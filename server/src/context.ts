import * as Y from "yjs";
import { z } from "zod";
import { prisma } from "./db";
import { getAccess } from "./permissions";

export const contextInput = z.object({
  mode: z.enum(["current", "selected", "all"]),
  fileIds: z.array(z.string()).max(50).default([]),
});

const MAX_CHARS = 100_000;
const SECRET_NAME = /^(\.env(\..*)?|.*\.(pem|key|p12|pfx)|id_(rsa|ed25519)|\.npmrc|(secrets?|credentials)(\..*)?)$/i;
const SECRET_CONTENT =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|(api[_-]?key|secret|password|token)["']?\s*[:=]\s*["'][^"'\s]{8,}["']|(postgres(ql)?|mysql|mongodb(\+srv)?):\/\/[^\s:]+:[^\s@]+@/i;

export async function getContext(userId: string, projectId: string, { mode, fileIds }: z.infer<typeof contextInput>) {
  const nodes = await prisma.fileNode.findMany({ where: { projectId } });
  const byId = new Map(nodes.map((n) => [n.id, n]));

  // Full path of a file, such as src/main.py
  const pathOf = (id: string): string => {
    const node = byId.get(id)!;
    return node.parentId ? `${pathOf(node.parentId)}/${node.name}` : node.name;
  };

  const wanted = nodes.filter(
    (n) => n.type === "FILE" && (mode === "all" || (mode === "current" ? n.id === fileIds[0] : fileIds.includes(n.id))),
  );

  const files: { id: string; path: string; content: string }[] = [];
  const skipped: { path: string; reason: string }[] = [];
  let total = 0;

  for (const node of wanted) {
    // Don't even reveal the names of files the user can't read
    if ((await getAccess(userId, projectId, node.id)) === "none") continue;

    const path = pathOf(node.id);

    // Use the live draft if there is one, otherwise the saved content
    let content = node.content;
    if (node.ydoc) {
      const doc = new Y.Doc();
      Y.applyUpdate(doc, node.ydoc);
      content = doc.getText("content").toString();
    }

    if (path.split("/").some((part) => SECRET_NAME.test(part)) || SECRET_CONTENT.test(content)) {
      skipped.push({ path, reason: "May contain secrets" });
    } else if (total + content.length > MAX_CHARS) {
      skipped.push({ path, reason: "Context is full" });
    } else {
      total += content.length;
      files.push({ id: node.id, path, content });
    }
  }

  return { files, skipped };
}