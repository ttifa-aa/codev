import type { Server } from "node:http";
import { setPersistence, setupWSConnection } from "@y/websocket-server/utils";
import * as Y from "yjs";
import { prisma } from "./db";
import { getAccess } from "./permissions";
import { WebSocketServer, type WebSocket } from "ws";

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

// Drops a read-only user's changes. Byte 0 is the message type (0 = document sync);
// byte 1 is 0 when asking for content, and 1 or 2 when sending changes.
function makeReadOnly(ws: WebSocket) {
  const on = ws.on.bind(ws);
  ws.on = ((event: string, handler: (...args: any[]) => void) => {
    if (event !== "message") return on(event, handler);
    return on(event, (data: ArrayBuffer) => {
      const bytes = new Uint8Array(data);
      if (bytes[0] === 0 && bytes[1] !== 0) return;
      handler(data);
    });
  }) as typeof ws.on;
}

export function startCollab(server: Server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 11 * 1024 * 1024 });

  server.on("upgrade", async (req, socket, head) => {
    if (req.url?.startsWith("/socket.io/")) return; // chat handles these
    socket.on("error", () => socket.destroy());

    try {
      // ws://localhost:4000/<fileId>?user=<name>
      const url = new URL(req.url ?? "/", "http://localhost");
      const file = await prisma.fileNode.findUnique({ where: { id: url.pathname.slice(1) } });
      const user = url.searchParams.get("user") ?? "dev";
      const access = file ? await getAccess(user, file.projectId, file.id) : "none";
      if (access === "none") return void socket.destroy();

      wss.handleUpgrade(req, socket, head, (ws) => {
        if (access !== "edit") makeReadOnly(ws);
        setupWSConnection(ws, req);
      });
    } catch (error) {
      console.error(error);
      socket.destroy();
    }
  });
}
const wss = new WebSocketServer({ noServer: true, maxPayload: 11 * 1024 * 1024 });