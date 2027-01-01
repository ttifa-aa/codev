import { useEffect, useState } from "react";
import type { editor } from "monaco-editor";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";

// Connects the editor to the shared room for one file
export function useCollab(codeEditor: editor.IStandaloneCodeEditor | null, fileId: string | null) {
  const [syncedId, setSyncedId] = useState<string | null>(null);

  useEffect(() => {
    const model = codeEditor?.getModel();
    if (!codeEditor || !model || !fileId) return;

    const doc = new Y.Doc();
    const provider = new WebsocketProvider("ws://localhost:4000", fileId, doc);
    provider.on("sync", (synced: boolean) => {
      if (synced) setSyncedId(fileId);
    });

    let binding: { destroy: () => void } | undefined;
    let cancelled = false;

    // Loaded here because y-monaco only works in the browser
    import("y-monaco").then(({ MonacoBinding }) => {
      if (cancelled || model.isDisposed()) return;
      model.setEOL(0); // same line endings for everyone
      binding = new MonacoBinding(doc.getText("content"), model, new Set([codeEditor]), provider.awareness);
    });

    return () => {
      cancelled = true;
      if (!model.isDisposed()) binding?.destroy();
      provider.destroy();
      doc.destroy();
      setSyncedId(null);
    };
  }, [codeEditor, fileId]);

  return syncedId !== null && syncedId === fileId;
}