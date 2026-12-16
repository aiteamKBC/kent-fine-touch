// Direct access to the isolated test backend (never the developer's).
import { execFileSync } from "node:child_process";
import path from "node:path";
import { backendEnv, python, root } from "./isolated";

export type AuditRecord = Record<string, unknown> & {
  productId?: string;
  collection?: string;
  role: string;
  action?: string;
};
// What the isolated database stored, read with a test-only command (the
// API has no back door for it).
const inspect = <T>(...args: string[]) =>
  JSON.parse(manage("test_inspect", ...args)) as T;
export const auditEntries = async (entity?: string, id?: string) =>
  inspect<{ entries: AuditRecord[] }>(
    "audit",
    ...(entity ? ["--entity", entity] : []),
    ...(id ? ["--id", id] : []),
  ).entries;
export const storedProduct = async (id: string) =>
  inspect<{ product: Record<string, unknown> }>("product", id).product;
export const storedCollections = async <T>() => inspect<T>("collections");
// Every collection back to its default order (highest price first).
export const resetCollections = async () => {
  inspect("reset-collections");
};
// Runs a Django management command against the isolated test database.
export function manage(...args: string[]) {
  return execFileSync(python, [path.join(root, "backend/manage.py"), ...args], {
    cwd: path.join(root, "backend"),
    env: backendEnv(),
    encoding: "utf8",
  });
}
