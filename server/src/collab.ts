import type { Server } from "node:http";
import { setPersistence, setupWSConnection } from "@y/websocket-server/utils";
import { WebSocketServer } from "ws";
import * as Y from "yjs";
import { prisma } from "./db";

const timers = new Map<string, NodeJS.Timeout>();

async function saveDraft(id: string, doc: Y.Doc) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  await prisma.fileNode
    .updateMany({ where: { id }, data: { ydoc: new Uint8Array(Y.encodeStateAsUpdate(doc)) } })
    .catch(console.error);
}

setPersistence({
  provider: null,
  // Runs when the first person opens a file
  bindState: async (id, doc) => {
    const file = await prisma.fileNode.findUnique({ where: { id } });
    if (!file) return;

    if (file.ydoc) Y.applyUpdate(doc, file.ydoc);
    else doc.getText("content").insert(0, file.content.replace(/\r\n/g, "\n"));

    doc.on("update", () => {
      clearTimeout(timers.get(id));
      timers.set(id, setTimeout(() => saveDraft(id, doc), 500));
    });
    await saveDraft(id, doc);
  },
  // Runs when the last person leaves
  writeState: async (id, doc) => {
    if (timers.has(id)) await saveDraft(id, doc);
  },
});

export function startCollab(server: Server) {
  const wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    if (req.url?.startsWith("/socket.io/")) return; // chat handles these
    wss.handleUpgrade(req, socket, head, (ws) => setupWSConnection(ws, req));
  });
}
const wss = new WebSocketServer({ noServer: true, maxPayload: 11 * 1024 * 1024 });