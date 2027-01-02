"use client";

import { useEffect, useState } from "react";
import Editor from "@monaco-editor/react";
import type { editor } from "monaco-editor";
import { io } from "socket.io-client";
import { createNode, deleteNode, getTree, renameNode, saveContent } from "@/lib/api";
import { useCollab } from "@/lib/useCollab";
import { usePanel } from "@/lib/usePanel";
import { currentUser } from "@/lib/user";
import type { FileNode, WorkspaceNode } from "@/types/workspace";
import ChatPanel from "./ChatPanel";
import EditorTabs from "./EditorTabs";
import FileExplorer from "./FileExplorer";
import FileTransfer from "./FileTransfer";
import PresenceBar from "./PresenceBar";
import RunPanel from "./RunPanel";

const LANGUAGES = ["plaintext", "typescript", "javascript", "python", "java", "markdown", "json"];

// Turns the tree into a plain list of files
const flatten = (nodes: WorkspaceNode[]): FileNode[] =>
  nodes.flatMap((n) => (n.type === "file" ? [n] : flatten(n.children)));

export default function Workspace() {
  const [files, setFiles] = useState<WorkspaceNode[]>([]);
  const [selected, setSelected] = useState<WorkspaceNode | null>(null);
  const [tabs, setTabs] = useState<FileNode[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  // The latest editor text, used to show unsaved changes
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [chosenLanguages, setChosenLanguages] = useState<Record<string, string>>({});
  const [codeEditor, setCodeEditor] = useState<editor.IStandaloneCodeEditor | null>(null);

  const [showFiles, toggleFiles] = usePanel("files");
  const [showRun, toggleRun] = usePanel("run");
  const [showSide, toggleSide] = usePanel("side");
  const [sideTab, setSideTab] = useState<"team" | "ai">("team");

  const active = tabs.find((t) => t.id === activeId);
  const { synced, status, peers } = useCollab(codeEditor, active?.id ?? null);
  const dirtyIds = tabs
    .filter((t) => drafts[t.id] !== undefined && drafts[t.id] !== t.content.replace(/\r\n/g, "\n"))
    .map((t) => t.id);

  // Load files on connect, and again whenever anyone changes them
  useEffect(() => {
    const socket = io("http://localhost:4000", { query: { projectId: "demo", user: currentUser() } });
    const reload = async () => {
      const tree = await getTree();
      setFiles(tree);
      const fresh = flatten(tree);
      setTabs((prev) => prev.flatMap((t) => fresh.find((f) => f.id === t.id) ?? []));
    };
    const safeReload = () => reload().catch(console.error);

    socket.on("connect", safeReload);
    socket.on("files:changed", safeReload);
    return () => {
      socket.disconnect();
    };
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
    setDrafts((d) => {
      const next = { ...d };
      delete next[id];
      return next;
    });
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

  const save = () => {
    if (!active || !dirtyIds.includes(active.id)) return;
    run(() => saveContent(active.id, drafts[active.id]));
  };

  // Ctrl+S (or Cmd+S) saves the open file
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const getSelection = () => {
    const model = codeEditor?.getModel();
    const range = codeEditor?.getSelection();
    if (!active || !model || !range || range.isEmpty()) return null;
    return { fileId: active.id, startLine: range.startLineNumber, snippet: model.getValueInRange(range) };
  };

  const openFileById = (id: string) => {
    const file = flatten(files).find((f) => f.id === id);
    if (file) openNode(file);
    else alert("File not found. Try refreshing.");
  };

  const toggles = [
    { label: "Files", open: showFiles, toggle: toggleFiles },
    { label: "Run", open: showRun, toggle: toggleRun },
    { label: "Chat", open: showSide, toggle: toggleSide },
  ];

  return (
    <div className="flex h-dvh flex-col gap-2 bg-slate-950 p-2 text-sm text-slate-300">
      <header className="flex h-11 shrink-0 items-center rounded-xl border border-slate-800 px-4 font-semibold text-white">
        CoDev
        <div className="ml-auto flex gap-2 text-xs font-normal">
          {toggles.map((t) => (
            <button
              key={t.label}
              type="button"
              aria-pressed={t.open}
              onClick={t.toggle}
              className={`cursor-pointer rounded px-2 py-1 ${t.open ? "bg-slate-700" : "text-slate-500"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 gap-2">
        <aside
          className={`${showFiles ? "" : "hidden"} w-48 shrink-0 overflow-auto rounded-xl border border-slate-800 sm:w-60`}
        >
          <h2 className="cursor-pointer px-3 py-2 font-medium text-slate-400" onClick={() => setSelected(null)}>
            Files
          </h2>
          <div className="flex flex-wrap gap-2 px-3 pb-2 text-xs">
            <button type="button" onClick={() => add("FILE")}>+ File</button>
            <button type="button" onClick={() => add("FOLDER")}>+ Folder</button>
            <button type="button" onClick={rename}>Rename</button>
            <button type="button" onClick={remove}>Delete</button>
          </div>
          <FileTransfer selected={selected} files={files} run={run} />
          <FileExplorer nodes={files} activeId={selected?.id ?? null} onOpen={openNode} />
        </aside>

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-800">
          <EditorTabs
            tabs={tabs}
            activeId={activeId}
            dirtyIds={dirtyIds}
            onSelect={selectTab}
            onClose={closeTab}
          />
          {active && <PresenceBar status={status} peers={peers} />}
          {active && (
            <div className="flex justify-end gap-2 px-2 py-1 text-xs">
              <select
                className="rounded bg-slate-900 px-2"
                value={chosenLanguages[active.id] ?? active.language}
                onChange={(e) => setChosenLanguages((c) => ({ ...c, [active.id]: e.target.value }))}
              >
                {LANGUAGES.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={save}
                disabled={!dirtyIds.includes(active.id)}
                className="cursor-pointer rounded bg-sky-600 px-3 py-1 text-white disabled:cursor-default disabled:opacity-40"
              >
                Save
              </button>
            </div>
          )}
          <div className="min-h-0 flex-1">
            {active ? (
              <Editor
                theme="vs-dark"
                path={active.id}
                language={chosenLanguages[active.id] ?? active.language}
                onMount={setCodeEditor}
                onChange={(value) => setDrafts((d) => ({ ...d, [active.id]: value ?? "" }))}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  automaticLayout: true,
                  readOnly: !synced || ["viewer", "commenter"].includes(currentUser()),
                }}
              />
            ) : (
              <p className="grid h-full place-items-center text-slate-500">Select a file to start editing</p>
            )}
          </div>
          {active && (
            <div className={showRun ? "" : "hidden"}>
              <RunPanel
                key={active.id}
                language={chosenLanguages[active.id] ?? active.language}
                code={drafts[active.id] ?? active.content}
              />
            </div>
          )}
        </main>

        {/* Hidden, not removed, so chat stays connected */}
        <div className={`${showSide ? "flex" : "hidden"} w-64 shrink-0 flex-col gap-1`}>
          <div className="flex gap-1 text-xs">
            {(["team", "ai"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSideTab(tab)}
                className={`flex-1 cursor-pointer rounded py-1 ${sideTab === tab ? "bg-slate-700 text-white" : "text-slate-500"}`}
              >
                {tab === "team" ? "Team chat" : "AI assistant"}
              </button>
            ))}
          </div>
          <div className={`${sideTab === "team" ? "flex" : "hidden"} min-h-0 flex-1`}>
            <ChatPanel getSelection={getSelection} onOpenFile={openFileById} />
          </div>
          {sideTab === "ai" && <p className="p-3 text-slate-500">The AI assistant is not connected yet.</p>}
        </div>
      </div>
    </div>
  );
}