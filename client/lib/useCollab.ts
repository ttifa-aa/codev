import { useEffect, useState } from "react";
import type { editor } from "monaco-editor";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
import { currentUser } from "./user";

export type Status = "connecting" | "connected" | "disconnected";
export interface Peer {
  id: number;
  name: string;
  color: string;
}

const COLORS = ["#f472b6", "#facc15", "#4ade80", "#c084fc", "#fb923c", "#2dd4bf"];

// A temporary name per browser tab, until login is connected
export function guestName() {
  const saved = sessionStorage.getItem("guestName");
  if (saved) return saved;
  const name = `Guest ${Math.floor(Math.random() * 900) + 100}`;
  sessionStorage.setItem("guestName", name);
  return name;
}

// Connects the editor to the shared room for one file
export function useCollab(codeEditor: editor.IStandaloneCodeEditor | null, fileId: string | null) {
  const [syncedId, setSyncedId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("connecting");
  const [peers, setPeers] = useState<Peer[]>([]);

  useEffect(() => {
    const model = codeEditor?.getModel();
    if (!codeEditor || !model || !fileId) return;

    const doc = new Y.Doc();
    const provider = new WebsocketProvider("ws://localhost:4000", fileId, doc, {
      params: { user: currentUser() },
      disableBc: true, // tabs sync only through the server
    });
    provider.on("sync", (synced: boolean) => {
      if (synced) setSyncedId(fileId);
    });
    // y-websocket reconnects by itself; this only reports the state
    provider.on("status", (event: { status: Status }) => setStatus(event.status));

    const { awareness } = provider;
    awareness.setLocalStateField("user", { name: guestName() });
    awareness.on("change", () => {
      const others: Peer[] = [];
      awareness.getStates().forEach((state, id) => {
        if (id === doc.clientID || !state.user) return;
        const name = String(state.user.name).replace(/[^\w ]/g, "");
        others.push({ id, name, color: COLORS[id % COLORS.length] });
      });
      setPeers(others);
    });

    let binding: { destroy: () => void } | undefined;
    let cancelled = false;

    // Loaded here because y-monaco only works in the browser
    import("y-monaco").then(({ MonacoBinding }) => {
      if (cancelled || model.isDisposed()) return;
      model.setEOL(0); // same line endings for everyone
      binding = new MonacoBinding(doc.getText("content"), model, new Set([codeEditor]), awareness);
    });

    return () => {
      cancelled = true;
      if (!model.isDisposed()) binding?.destroy();
      provider.destroy();
      doc.destroy();
      setSyncedId(null);
      setStatus("connecting");
      setPeers([]);
    };
  }, [codeEditor, fileId]);

  return { synced: syncedId !== null && syncedId === fileId, status, peers };
}