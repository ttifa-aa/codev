import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import { z } from "zod";
import { prisma } from "./db";
import { storage } from "./storage";
import { runCode } from "./run";
import { startCollab } from "./collab";
import { startChat } from "./chat";
import { getAccess } from "./permissions";
import { contextInput, getContext } from "./context";

const app = express();
app.use(cors({ origin: "http://localhost:3000" }));
app.use(express.json({ limit: "25mb" }));

// Check permission for every file request
app.use("/api/projects/:projectId/files", async (req, res, next) => {
  const user = req.header("x-user-id") ?? "dev";
  const fileId = req.path.split("/")[1] || req.body?.parentId || undefined;
  const access = await getAccess(user, String(req.params.projectId), fileId);
  const allowed = req.method === "GET" ? access !== "none" : access === "edit";
  if (!allowed) return res.status(403).json({ error: "You don't have permission to do that" });
  next();
});

// Tell everyone in the project when files change
app.use("/api/projects/:projectId/files", (req, res, next) => {
  const projectId = String(req.params.projectId);
  res.on("finish", () => {
    if (req.method !== "GET" && res.statusCode < 400) io.to(projectId).emit("files:changed");
  });
  next();
});

app.get("/api/projects/:projectId/files", async (req, res) => {
  const files = await prisma.fileNode.findMany({
    where: { projectId: req.params.projectId },
    omit: { ydoc: true },
  });
  const user = req.header("x-user-id") ?? "dev";
  const access = await Promise.all(files.map((f) => getAccess(user, f.projectId, f.id)));
  res.json(files.filter((_, i) => access[i] !== "none"));
});

const newNode = z.object({
  name: z.string().trim().min(1).max(255).regex(/^[^/\\]+$/),
  type: z.enum(["FILE", "FOLDER"]),
  parentId: z.string().nullable().default(null),
  content: z.string().default(""),
});
app.post("/api/projects/:projectId/context", async (req, res) => {
  const input = contextInput.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Invalid request" });

  const user = req.header("x-user-id") ?? "dev";
  const { projectId } = req.params;
  if ((await getAccess(user, projectId)) === "none") {
    return res.status(403).json({ error: "You don't have permission to do that" });
  }
  res.json(await getContext(user, projectId, input.data));
});
app.post("/api/projects/:projectId/files", async (req, res) => {
  const input = newNode.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Invalid input" });

  const { projectId } = req.params;
  const { name, type, parentId } = input.data;

  if (parentId) {
    const parent = await prisma.fileNode.findFirst({
      where: { id: parentId, projectId, type: "FOLDER" },
    });
    if (!parent) return res.status(400).json({ error: "Folder not found" });
  }

  const duplicate = await prisma.fileNode.findFirst({ where: { projectId, parentId, name } });
  if (duplicate) return res.status(409).json({ error: "Name already exists" });

  const content = type === "FILE" ? input.data.content : "";
  const size = await storage.check(projectId, content);
  const node = await prisma.fileNode.create({
    data: { projectId, parentId, name, type, content, size },
  });
  res.status(201).json(node);
});

app.patch("/api/projects/:projectId/files/:id", async (req, res) => {
  const input = z.object({ name: newNode.shape.name }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Invalid name" });

  const { projectId, id } = req.params;
  const node = await prisma.fileNode.findFirst({ where: { id, projectId } });
  if (!node) return res.status(404).json({ error: "Not found" });

  const duplicate = await prisma.fileNode.findFirst({
    where: { projectId, parentId: node.parentId, name: input.data.name, id: { not: id } },
  });
  if (duplicate) return res.status(409).json({ error: "Name already exists" });

  const updated = await prisma.fileNode.update({
    where: { id },
    data: { name: input.data.name },
    omit: { ydoc: true },
  });
  res.json(updated);
});

app.delete("/api/projects/:projectId/files/:id", async (req, res) => {
  const { projectId, id } = req.params;
  const { count } = await prisma.fileNode.deleteMany({ where: { id, projectId } });
  if (!count) return res.status(404).json({ error: "Not found" });
  res.status(204).end();
});

app.put("/api/projects/:projectId/files/:id/content", async (req, res) => {
  const input = z.object({ content: z.string() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Invalid content" });

  const { projectId, id } = req.params;
  const saved = await storage.save(projectId, id, input.data.content);
  if (!saved) return res.status(404).json({ error: "File not found" });
  res.status(204).end();
});

app.get("/api/projects/:projectId/usage", async (req, res) => {
  res.json(await storage.usage(req.params.projectId));
});

app.post("/api/run", runCode);

const server = app.listen(4000, () => console.log("API on http://localhost:4000"));
startCollab(server);
const io = startChat(app, server);

const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
  const status = err.status ?? 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? "Something went wrong" : err.message });
};
app.use(handleError);