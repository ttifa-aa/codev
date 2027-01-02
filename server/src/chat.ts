import type { Server as HttpServer } from "node:http";
import type { Express } from "express";
import { Server } from "socket.io";
import { z } from "zod";
import { prisma } from "./db";
import { getAccess } from "./permissions";

const newMessage = z.object({
  author: z.string().trim().min(1).max(40),
  content: z.string().trim().min(1).max(2000),
  code: z
    .object({
      fileId: z.string(),
      startLine: z.number().int().positive(),
      snippet: z.string().min(1).max(5000),
    })
    .optional(),
});

type Message = NonNullable<Awaited<ReturnType<typeof prisma.message.findFirst>>>;

// Removes the code snippet if this user can't access its file
async function visibleTo(userId: string, message: Message) {
  if (!message.fileId) return message;
  const access = await getAccess(userId, message.projectId, message.fileId);
  if (access !== "none") return message;
  return { ...message, fileId: null, fileName: null, startLine: null, snippet: null };
}

export function startChat(app: Express, server: HttpServer) {
  const io = new Server(server, { cors: { origin: "http://localhost:3000" } });

  // Only project members may join the project's room
  io.use(async (socket, next) => {
    const { projectId, user = "dev" } = socket.handshake.query;
    if (typeof projectId !== "string" || typeof user !== "string") return next(new Error("Bad request"));
    if ((await getAccess(user, projectId)) === "none") return next(new Error("Not allowed"));
    socket.data = { projectId, user };
    next();
  });
  io.on("connection", (socket) => {
    socket.join(socket.data.projectId);
  });

  // Sends a message to each person, filtered for them
  async function broadcast(event: string, message: Message) {
    for (const socket of await io.in(message.projectId).fetchSockets()) {
      socket.emit(event, await visibleTo(socket.data.user, message));
    }
  }

  async function trim(projectId: string) {
    const old = await prisma.message.findMany({
      where: { projectId, pinned: false },
      orderBy: { createdAt: "desc" },
      skip: 250,
      select: { id: true },
    });
    if (!old.length) return;
    const ids = old.map((m) => m.id);
    await prisma.message.deleteMany({ where: { id: { in: ids } } });
    io.to(projectId).emit("chat:removed", ids);
  }

  app.use("/api/projects/:projectId/messages", async (req, res, next) => {
    const user = req.header("x-user-id") ?? "dev";
    const access = await getAccess(user, String(req.params.projectId));
    const allowed =
      req.method === "GET" ? access !== "none"
      : req.method === "POST" ? access === "edit" || access === "comment"
      : access === "edit"; // pin and unpin
    if (!allowed) return res.status(403).json({ error: "You don't have permission to do that" });
    next();
  });

  app.get("/api/projects/:projectId/messages", async (req, res) => {
    const user = req.header("x-user-id") ?? "dev";
    const messages = await prisma.message.findMany({
      where: { projectId: req.params.projectId },
      orderBy: { createdAt: "asc" },
    });
    res.json(await Promise.all(messages.map((m) => visibleTo(user, m))));
  });

  app.post("/api/projects/:projectId/messages", async (req, res) => {
    const input = newMessage.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Invalid message" });

    const { projectId } = req.params;
    const { author, content, code } = input.data;

    let link = {};
    if (code) {
      const user = req.header("x-user-id") ?? "dev";
      const file = await prisma.fileNode.findFirst({
        where: { id: code.fileId, projectId, type: "FILE" },
      });
      if (!file || (await getAccess(user, projectId, file.id)) === "none") {
        return res.status(400).json({ error: "File not found" });
      }
      link = { ...code, fileName: file.name };
    }

    const message = await prisma.message.create({ data: { projectId, author, content, ...link } });
    await broadcast("chat:new", message);
    await trim(projectId);
    res.status(201).json(message);
  });

  app.patch("/api/projects/:projectId/messages/:id", async (req, res) => {
    const input = z.object({ pinned: z.boolean() }).safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Invalid request" });

    const { projectId, id } = req.params;
    await prisma.message.updateMany({ where: { id, projectId }, data: input.data });
    const message = await prisma.message.findFirst({ where: { id, projectId } });
    if (!message) return res.status(404).json({ error: "Message no longer exists" });

    await broadcast("chat:updated", message);
    // Unpinning an old message can push it past the 250 limit
    await trim(projectId);
    res.status(204).end();
  });

  return io;
}