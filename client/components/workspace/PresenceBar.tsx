import type { Peer, Status } from "@/lib/useCollab";

// Draws each collaborator's selection, cursor line and name in Monaco
const cursorStyle = ({ id, name, color }: Peer) => `
.yRemoteSelection-${id} { background-color: ${color}40; }
.yRemoteSelectionHead-${id} { position: absolute; height: 100%; border-left: 2px solid ${color}; }
.yRemoteSelectionHead-${id}::after {
  content: "${name}"; position: absolute; top: 100%; left: -2px; z-index: 10;
  padding: 0 4px; font-size: 11px; white-space: nowrap; background: ${color}; color: #020617;
}`;

export default function PresenceBar({ status, peers }: { status: Status; peers: Peer[] }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1 text-xs">
      <style>{peers.map(cursorStyle).join("")}</style>
      <span className={status === "connected" ? "text-green-400" : "text-amber-400"}>
        ● {status === "connected" ? "Connected" : "Reconnecting…"}
      </span>
      {peers.map((p) => (
        <span key={p.id} className="rounded-full px-2 text-slate-950" style={{ background: p.color }}>
          {p.name}
        </span>
      ))}
    </div>
  );
}