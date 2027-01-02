export type Access = "none" | "comment" | "read" | "edit";

// TEMPORARY until A5/A9. It trusts the name the browser sends, so it is NOT security.
const ROLES: Record<string, Access> = {
  dev: "edit", // used when the address has no ?as=
  commenter: "comment",
  viewer: "read",
};

export async function getAccess(userId: string, projectId: string, fileId?: string): Promise<Access> {
  if (process.env.NODE_ENV === "production") return "none";
  return ROLES[userId] ?? "none";
}