"use client";

import { useState } from "react";
import type {  WorkspaceNode } from "@/types/workspace";

interface Props {
  nodes: WorkspaceNode[];
  activeId: string | null;
  onOpen: (node: WorkspaceNode) => void;
  depth?: number;
}

export default function FileExplorer({ nodes, activeId, onOpen, depth = 0 }: Props) {
  const [closed, setClosed] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // Folders first, then alphabetical
  const sorted = [...nodes].sort(
    (a, b) => Number(a.type === "file") - Number(b.type === "file") || a.name.localeCompare(b.name),
  );

  return (
    <ul>
      {sorted.map((node) => {
        const isOpen = !closed.has(node.id);
        return (
          <li key={node.id}>
            <button
              type="button"
              onClick={() => {
                if (node.type === "folder") toggle(node.id);
                onOpen(node);
              }}
              aria-expanded={node.type === "folder" ? isOpen : undefined}
              style={{ paddingLeft: depth * 14 + 12 }}
              className={`flex w-full items-center gap-2 py-1 pr-2 text-left hover:bg-slate-800 ${
                node.id === activeId ? "bg-slate-800 text-white" : ""
              }`}
            >
              <span aria-hidden className="w-3 text-slate-500">
                {node.type === "folder" ? (isOpen ? "▾" : "▸") : ""}
              </span>
              <span className="truncate">{node.name}</span>
            </button>
            {node.type === "folder" && isOpen && (
              <FileExplorer nodes={node.children} activeId={activeId} onOpen={onOpen} depth={depth + 1} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
