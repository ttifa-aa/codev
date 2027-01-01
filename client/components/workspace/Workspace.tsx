"use client";

import { useEffect, useState } from "react";
import Editor from "@monaco-editor/react";
import { createNode, deleteNode, getTree, renameNode } from "@/lib/api";
import type { FileNode, WorkspaceNode } from "@/types/workspace";
import EditorTabs from "./EditorTabs";
import FileExplorer from "./FileExplorer";

// Turns the tree into a plain list of files
const flatten = (nodes: WorkspaceNode[]): FileNode[] =>
  nodes.flatMap((n) => (n.type === "file" ? [n] : flatten(n.children)));

export default function Workspace() {
  const [files, setFiles] = useState<WorkspaceNode[]>([]);
  const [selected, setSelected] = useState<WorkspaceNode | null>(null);
  const [tabs, setTabs] = useState<FileNode[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  // Edited text is kept here so it survives switching and closing tabs
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const active = tabs.find((t) => t.id === activeId);

  useEffect(() => {
    getTree().then(setFiles).catch(console.error);
  }, []);

  const openNode = (node: WorkspaceNode) => {
    setSelected(node);
    if (node.type === "folder") return;
    setTabs((prev) => (prev.some((t) => t.id === node.id) ? prev : [...prev, node]));
    setActiveId(node.id);
  };

  const selectTab = (id: string) => {
    setActiveId(id);
    setSelected(tabs.find((t) => t.id === id) ?? null);
  };

  const closeTab = (id: string) => {
    const index = tabs.findIndex((t) => t.id === id);
    const rest = tabs.filter((t) => t.id !== id);
    setTabs(rest);
    if (id === activeId) setActiveId((rest[index] ?? rest[index - 1])?.id ?? null);
  };

  // Make a change, then reload the tree and update open tabs
  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      const tree = await getTree();
      setFiles(tree);
      const fresh = flatten(tree);
      const nextTabs = tabs.flatMap((t) => fresh.find((f) => f.id === t.id) ?? []);
      setTabs(nextTabs);
      if (!nextTabs.some((t) => t.id === activeId)) setActiveId(nextTabs[0]?.id ?? null);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Something went wrong");
    }
  };

  const add = (type: "FILE" | "FOLDER") => {
    const name = prompt(`New ${type.toLowerCase()} name`);
    if (!name) return;
    const parentId = selected?.type === "folder" ? selected.id : (selected?.parentId ?? null);
    run(() => createNode(name, type, parentId));
  };

  const rename = () => {
    if (!selected) return;
    const name = prompt("New name", selected.name);
    if (!name) return;
    run(() => renameNode(selected.id, name));
    setSelected(null);
  };

  const remove = () => {
    if (!selected || !confirm(`Delete ${selected.name}?`)) return;
    run(() => deleteNode(selected.id));
    setSelected(null);
  };

  return (
    <div className="flex h-dvh flex-col gap-2 bg-slate-950 p-2 text-sm text-slate-300">
      <header className="flex h-11 shrink-0 items-center rounded-xl border border-slate-800 px-4 font-semibold text-white">
        CoDev
      </header>
      <div className="flex min-h-0 flex-1 gap-2">
        <aside className="w-48 shrink-0 overflow-auto rounded-xl border border-slate-800 sm:w-60">
          <h2 className="cursor-pointer px-3 py-2 font-medium text-slate-400" onClick={() => setSelected(null)}>
            Files
          </h2>
          <div className="flex flex-wrap gap-2 px-3 pb-2 text-xs">
            <button type="button" onClick={() => add("FILE")}>+ File</button>
            <button type="button" onClick={() => add("FOLDER")}>+ Folder</button>
            <button type="button" onClick={rename}>Rename</button>
            <button type="button" onClick={remove}>Delete</button>
          </div>
          <FileExplorer nodes={files} activeId={selected?.id ?? null} onOpen={openNode} />
        </aside>
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-800">
          <EditorTabs tabs={tabs} activeId={activeId} onSelect={selectTab} onClose={closeTab} />
          <div className="min-h-0 flex-1">
            {active ? (
              <Editor
                theme="vs-dark"
                path={active.id}
                language={active.language}
                value={drafts[active.id] ?? active.content}
                onChange={(value) => setDrafts((d) => ({ ...d, [active.id]: value ?? "" }))}
                options={{ minimap: { enabled: false }, fontSize: 14, automaticLayout: true }}
              />
            ) : (
              <p className="grid h-full place-items-center text-slate-500">Select a file to start editing</p>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}