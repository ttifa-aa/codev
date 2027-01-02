import { useEffect, useRef, useState, type FormEvent } from "react";
import { io } from "socket.io-client";
import { guestName } from "@/lib/useCollab";
import { currentUser } from "@/lib/user";

const SERVER = "http://localhost:4000";
const API = `${SERVER}/api/projects/demo/messages`;

export interface Selection {
  fileId: string;
  startLine: number;
  snippet: string;
}

interface Message {
  id: string;
  author: string;
  content: string;
  createdAt: string;
  pinned: boolean;
  fileId: string | null;
  fileName: string | null;
  startLine: number | null;
  snippet: string | null;
}

interface Props {
  getSelection: () => Selection | null;
  onOpenFile: (fileId: string) => void;
}

export default function ChatPanel({ getSelection, onOpenFile }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const socket = io(SERVER, { query: { projectId: "demo", user: currentUser() } });
    // Adds new messages and replaces updated ones
    const merge = (incoming: Message[]) =>
      setMessages((old) => {
        const all = new Map([...old, ...incoming].map((m) => [m.id, m]));
        return [...all.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      });

    socket.on("chat:new", (m: Message) => merge([m]));
    socket.on("chat:updated", (m: Message) => merge([m]));
    socket.on("chat:removed", (ids: string[]) =>
      setMessages((old) => old.filter((m) => !ids.includes(m.id))),
    );
    socket.on("connect", () => {
      fetch(API, { headers: { "x-user-id": currentUser() } })
      .then((res) => res.json())
      .then(merge)
      .catch(() => setError("Could not load messages"));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Scroll down only when a new latest message arrives
  const lastId = messages.at(-1)?.id;
  useEffect(() => {
    bottom.current?.scrollIntoView();
  }, [lastId]);

  const request = async (url: string, method: string, body: object) => {
    setError("");
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", "x-user-id": currentUser() },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
      return false;
    }
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (await request(API, "POST", { author: guestName(), content: text })) setText("");
  };

  const shareSelection = async () => {
    const code = getSelection();
    if (!code) return setError("Select some code in the editor first");
    const content = text.trim() || "Shared code";
    if (await request(API, "POST", { author: guestName(), content, code })) setText("");
  };

  const show = (m: Message) => (
    <div key={m.id}>
      <div className="flex justify-between text-xs">
        <span className="text-sky-400">{m.author}</span>
        <button
          type="button"
          className="cursor-pointer text-slate-500 hover:text-white"
          onClick={() => request(`${API}/${m.id}`, "PATCH", { pinned: !m.pinned })}
        >
          {m.pinned ? "Unpin" : "Pin"}
        </button>
      </div>
      <div className="whitespace-pre-wrap break-words">{m.content}</div>
      {m.snippet && m.fileId && (
        <div className="mt-1 rounded bg-slate-900 p-2 text-xs">
          <button type="button" className="cursor-pointer text-sky-400 underline" onClick={() => onOpenFile(m.fileId!)}>
            {m.fileName}, line {m.startLine}
          </button>
          <pre className="mt-1 max-h-32 overflow-auto">{m.snippet}</pre>
        </div>
      )}
    </div>
  );

  const pinned = messages.filter((m) => m.pinned);

  return (
    <aside className="flex w-64 shrink-0 flex-col rounded-xl border border-slate-800">
      <h2 className="px-3 py-2 font-medium text-slate-400">Chat</h2>
      {pinned.length > 0 && (
        <div className="max-h-40 shrink-0 space-y-2 overflow-auto border-b border-slate-800 px-3 pb-2">
          <div className="text-xs text-amber-400">Pinned</div>
          {pinned.map(show)}
        </div>
      )}
      <div className="min-h-0 flex-1 space-y-2 overflow-auto px-3">
        {messages.map(show)}
        <div ref={bottom} />
      </div>
      {error && <p className="px-3 text-xs text-red-400">{error}</p>}
      <button type="button" onClick={shareSelection} className="cursor-pointer px-3 pt-1 text-left text-xs text-sky-400">
        Share selected code
      </button>
      <form onSubmit={send} className="flex gap-2 p-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          placeholder="Message"
          className="min-w-0 flex-1 rounded bg-slate-900 px-2 py-1"
        />
        <button type="submit" className="cursor-pointer rounded bg-sky-600 px-3 text-white">Send</button>
      </form>
    </aside>
  );
}