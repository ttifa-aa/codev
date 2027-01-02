import { prisma } from "./db";

const MB = 1024 * 1024;
const MAX_FILE = 10 * MB;
const MAX_PROJECT = 100 * MB;

class LimitError extends Error {
  status = 413; // "Payload Too Large"
}

export const storage = {
  // How much space the project is using
  async usage(projectId: string) {
    const total = await prisma.fileNode.aggregate({ where: { projectId }, _sum: { size: true } });
    return { used: total._sum.size ?? 0, limit: MAX_PROJECT };
  },

  // Throws if this content would break a limit
  async check(projectId: string, content: string, fileId?: string) {
    const size = Buffer.byteLength(content);
    if (size > MAX_FILE) throw new LimitError("File is larger than 10 MB");

    // Space used by all the other files in the project
    const used = await prisma.fileNode.aggregate({
      where: { projectId, ...(fileId ? { id: { not: fileId } } : {}) },
      _sum: { size: true },
    });
    if ((used._sum.size ?? 0) + size > MAX_PROJECT) {
      throw new LimitError("Project storage limit of 100 MB reached");
    }
    return size;
  },

  // Returns false if the file doesn't exist
  async save(projectId: string, fileId: string, content: string) {
    const size = await this.check(projectId, content, fileId);
    const { count } = await prisma.fileNode.updateMany({
      where: { id: fileId, projectId, type: "FILE" },
      data: { content, size },
    });
    return count > 0;
  },
};