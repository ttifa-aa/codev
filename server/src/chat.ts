import type { Server as HttpServer } from "node:http";
import type { Express } from "express";
import { Server } from "socket.io";
import { z } from "zod";
import { prisma } from "./db";

const newMessage = z.object({
  author: z.string().trim().min(1).max(40),
  content: z.string().trim().min(1).max(2000),
});

export function startChat(app: Express, server: HttpServer) {
  const io = new Server(server, { cors: { origin: "http://localhost:3000" } });

  // Each project has its own chat room
  io.on("connection", (socket) => {
    const { projectId } = socket.handshake.query;
    if (typeof projectId === "string") socket.join(projectId);
  });

  // History: the latest 250 messages, oldest first
  app.get("/api/projects/:projectId/messages", async (req, res) => {
    const messages = await prisma.message.findMany({
      where: { projectId: req.params.projectId },
      orderBy: { createdAt: "desc" },
      take: 250,
    });
    res.json(messages.reverse());
  });

  // Save first, then send to everyone in the room
  app.post("/api/projects/:projectId/messages", async (req, res) => {
    const input = newMessage.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Invalid message" });

    const { projectId } = req.params;
    const message = await prisma.message.create({ data: { projectId, ...input.data } });
    io.to(projectId).emit("chat:new", message);
    res.status(201).json(message);
  });
}