// TEMPORARY until login is connected
export const currentUser = () =>
  typeof window === "undefined" ? "dev" : (new URLSearchParams(window.location.search).get("as") ?? "dev");