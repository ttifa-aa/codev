export interface FileNode {
  id: string;
  name: string;
  type: "file";
  parentId: string | null;
  language: string;
  content: string;
}

export interface FolderNode {
  id: string;
  name: string;
  type: "folder";
  parentId: string | null;
  children: WorkspaceNode[];
}

export type WorkspaceNode = FileNode | FolderNode;
