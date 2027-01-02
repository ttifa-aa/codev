export type Access = "none" | "comment" | "read" | "edit";

// TEMPORARY until A5/A9. It trusts the name the browser sends, so it is NOT security.
export async function getAccess(userId: string, projectId: string, fileId?: string): Promise<Access> {
  if (process.env.NODE_ENV === "production") return "none";
  if (userId === "outsider") return "none";
  if (userId === "viewer") return "read";
  return "edit";
}