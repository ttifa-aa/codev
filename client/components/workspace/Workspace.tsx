"use client";

import Editor from "@monaco-editor/react";
import EditorTabs from "./EditorTabs";
import FileExplorer from "./FileExplorer";
import { useEffect, useState } from "react";
import { getTree } from "@/lib/api";
import type { FileNode, WorkspaceNode } from "@/types/workspace";

export default function Workspace() {
  const [tabs, setTabs] = useState<FileNode[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [files, setFiles] = useState<WorkspaceNode[]>([]);

  useEffect(() => {
  getTree().then(setFiles).catch(console.error);
}, []);
  // Edited text is kept here so it survives switching and closing tabs
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const active = tabs.find((t) => t.id === activeId);

  const openFile = (file: FileNode) => {
    setTabs((prev) => (prev.some((t) => t.id === file.id) ? prev : [...prev, file]));
    setActiveId(file.id);
  };

  const closeTab = (id: string) => {
    const index = tabs.findIndex((t) => t.id === id);
    const rest = tabs.filter((t) => t.id !== id);
    setTabs(rest);
    if (id === activeId) setActiveId((rest[index] ?? rest[index - 1])?.id ?? null);
  };

  return (
    <div className="flex h-dvh flex-col gap-2 bg-slate-950 p-2 text-sm text-slate-300">
      <header className="flex h-11 shrink-0 items-center rounded-xl border border-slate-800 px-4 font-semibold text-white">
        CoDev
      </header>
      <div className="flex min-h-0 flex-1 gap-2">
        <aside className="w-48 shrink-0 overflow-auto rounded-xl border border-slate-800 sm:w-60">
          <h2 className="px-3 py-2 font-medium text-slate-400">Files</h2>
          <FileExplorer nodes={files} activeId={activeId} onOpen={openFile} />
        </aside>
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-800">
          <EditorTabs tabs={tabs} activeId={activeId} onSelect={setActiveId} onClose={closeTab} />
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