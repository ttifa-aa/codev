import { useEffect, useRef, useState, type FormEvent } from "react";
import { io } from "socket.io-client";
import { guestName } from "@/lib/useCollab";

const SERVER = "http://localhost:4000";
const API = `${SERVER}/api/projects/demo/messages`;

interface Message {
  id: string;
  author: string;
  content: string;
  createdAt: string;
}

export default function ChatPanel() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const socket = io(SERVER, { query: { projectId: "demo" } });
    const add = (incoming: Message[]) =>
      setMessages((old) => {
        const all = new Map([...old, ...incoming].map((m) => [m.id, m]));
        return [...all.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      });

    socket.on("chat:new", (message: Message) => add([message]));
    // Load history on every connect, so nothing is missed after a reconnect
    socket.on("connect", () => {
      fetch(API).then((res) => res.json()).then(add).catch(() => setError("Could not load messages"));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView();
  }, [messages]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setError("");
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author: guestName(), content: text }),
      });
      if (!res.ok) throw new Error();
      setText("");
    } catch {
      setError("Message not sent");
    }
  };

  return (
    <aside className="flex w-64 shrink-0 flex-col rounded-xl border border-slate-800">
      <h2 className="px-3 py-2 font-medium text-slate-400">Chat</h2>
      <div className="min-h-0 flex-1 space-y-2 overflow-auto px-3">
        {messages.map((m) => (
          <div key={m.id}>
            <div className="text-xs text-sky-400">{m.author}</div>
            <div className="whitespace-pre-wrap break-words">{m.content}</div>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      {error && <p className="px-3 text-xs text-red-400">{error}</p>}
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