import type { FileNode } from "@/types/workspace";

interface Props {
  tabs: FileNode[];
  activeId: string | null;
  dirtyIds: string[];
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
}

export default function EditorTabs({ tabs, activeId, dirtyIds, onSelect, onClose }: Props) {
  return (
    <div className="flex h-10 shrink-0 gap-1 overflow-x-auto border-b border-slate-800 px-1 pt-1">
      {tabs.map((file) => (
        <div
          key={file.id}
          className={`flex items-center rounded-t-lg ${
            file.id === activeId ? "bg-[#1e1e1e] text-white shadow-[inset_0_2px_0_#38bdf8]" : "text-slate-400"
          }`}
        >
          <button type="button" className="h-full pl-3 pr-2" onClick={() => onSelect(file.id)}>
            {file.name}
            {dirtyIds.includes(file.id) && <span className="ml-1 text-sky-400">●</span>}
          </button>
          <button
            type="button"
            aria-label={`Close ${file.name}`}
            className="mr-1 rounded px-1.5 hover:bg-slate-700"
            onClick={() => onClose(file.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}