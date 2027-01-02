/*
  Warnings:

  - A unique constraint covering the columns `[projectId,parentId,name]` on the table `FileNode` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "FileNode_projectId_parentId_idx";

-- AlterTable
ALTER TABLE "FileNode" ADD COLUMN     "size" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "FileNode_projectId_idx" ON "FileNode"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "FileNode_projectId_parentId_name_key" ON "FileNode"("projectId", "parentId", "name");
