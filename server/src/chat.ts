import type { Server as HttpServer } from "node:http";
import type { Express } from "express";
import { Server } from "socket.io";
import { z } from "zod";
import { prisma } from "./db";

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

export function startChat(app: Express, server: HttpServer) {
  const io = new Server(server, { cors: { origin: "http://localhost:3000" } });

  io.on("connection", (socket) => {
    const { projectId } = socket.handshake.query;
    if (typeof projectId === "string") socket.join(projectId);
  });

  // Delete unpinned messages beyond the newest 250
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

  app.get("/api/projects/:projectId/messages", async (req, res) => {
    const messages = await prisma.message.findMany({
      where: { projectId: req.params.projectId },
      orderBy: { createdAt: "asc" },
    });
    res.json(messages);
  });

  app.post("/api/projects/:projectId/messages", async (req, res) => {
    const input = newMessage.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Invalid message" });

    const { projectId } = req.params;
    const { author, content, code } = input.data;

    let link = {};
    if (code) {
      // The file must belong to this project
      const file = await prisma.fileNode.findFirst({
        where: { id: code.fileId, projectId, type: "FILE" },
      });
      if (!file) return res.status(400).json({ error: "File not found" });
      link = { ...code, fileName: file.name };
    }

    const message = await prisma.message.create({ data: { projectId, author, content, ...link } });
    io.to(projectId).emit("chat:new", message);
    await trim(projectId);
    res.status(201).json(message);
  });

  app.patch("/api/projects/:projectId/messages/:id", async (req, res) => {
    const input = z.object({ pinned: z.boolean() }).safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Invalid request" });

    const { projectId, id } = req.params;
    await prisma.message.updateMany({ where: { id, projectId }, data: input.data });
    const message = await prisma.message.findFirst({ where: { id, projectId } });
    if (!message) return res.status(404).json({ error: "Not found" });

    io.to(projectId).emit("chat:updated", message);
    await trim(projectId);
    res.json(message);
  });
    return io;
}