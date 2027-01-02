import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// Whether a panel is open, remembered in this browser
export function usePanel(name: string) {
  const key = `panel:${name}`;
  const open = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key) !== "closed",
    () => true, // while rendering on the server
  );

  const toggle = () => {
    localStorage.setItem(key, open ? "closed" : "open");
    listeners.forEach((listener) => listener());
  };

  return [open, toggle] as const;
}