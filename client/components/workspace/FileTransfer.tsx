import { useEffect, useState, type ChangeEvent } from "react";
import { createNode, getTree } from "@/lib/api";
import type { WorkspaceNode } from "@/types/workspace";

const MB = 1024 * 1024;

interface Props {
  selected: WorkspaceNode | null;
  files: WorkspaceNode[];
  run: (action: () => Promise<void>) => Promise<void>;
}

const find = (nodes: WorkspaceNode[], id: string): WorkspaceNode | undefined => {
  for (const node of nodes) {
    if (node.id === id) return node;
    const child = node.type === "folder" ? find(node.children, id) : undefined;
    if (child) return child;
  }
};

export default function FileTransfer({ selected, files, run }: Props) {
  const [used, setUsed] = useState(0);
  const parentId = selected?.type === "folder" ? selected.id : (selected?.parentId ?? null);

  // Refresh the total whenever the file tree changes
  useEffect(() => {
    fetch("http://localhost:4000/api/projects/demo/usage")
      .then((res) => res.json())
      .then((data) => setUsed(data.used))
      .catch(console.error);
  }, [files]);

  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(e.target.files ?? []);
    e.target.value = ""; // allows picking the same file again

    for (const file of chosen) {
      await run(async () => {
        if (file.size > 10 * MB) throw new Error(`${file.name} is larger than 10 MB`);
        let content: string;
        try {
          content = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
        } catch {
          throw new Error(`${file.name} is not a text file`);
        }
        if (content.includes("\0")) throw new Error(`${file.name} is not a text file`);
        await createNode(file.name, "FILE", parentId, content);
      });
    }
  };

  const download = async () => {
    if (selected?.type !== "file") return;
    // Fetch again to get the latest saved version
    const latest = find(await getTree(), selected.id);
    if (latest?.type !== "file") return alert("File not found");

    const url = URL.createObjectURL(new Blob([latest.content], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = latest.name;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 px-3 pb-2 text-xs">
      <label className="cursor-pointer">
        Upload
        <input type="file" multiple className="hidden" onChange={upload} />
      </label>
      <button type="button" onClick={download} disabled={selected?.type !== "file"} className="disabled:opacity-40">
        Download
      </button>
      <span className="w-full text-slate-500">{(used / MB).toFixed(2)} MB of 100 MB used</span>
    </div>
  );
}