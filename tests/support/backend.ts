// Direct access to the isolated test backend (never the developer's).
import { execFileSync } from "node:child_process";
import path from "node:path";
import { backendEnv, backendUrl, python, root, serviceToken } from "./isolated";

export async function backendGet<T>(route: string, role = "SUPER_ADMIN") {
  const response = await fetch(`${backendUrl}/api/v1/${route}`, {
    headers: {
      Authorization: `Service ${serviceToken}`,
      "X-Kent-Staff-Role": role,
    },
  });
  if (!response.ok) throw new Error(`${route}: ${response.status}`);
  return (await response.json()) as T;
}
export async function backendSend(
  route: string,
  method: "PUT" | "DELETE",
  body?: unknown,
  role = "SUPER_ADMIN",
) {
  return fetch(`${backendUrl}/api/v1/${route}`, {
    method,
    headers: {
      Authorization: `Service ${serviceToken}`,
      "X-Kent-Staff-Role": role,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
export type AuditRecord = Record<string, unknown> & {
  productId?: string;
  collection?: string;
  role: string;
  action?: string;
};
export const auditEntries = async (entity?: string, id?: string) =>
  (
    await backendGet<{ entries: AuditRecord[] }>(
      `audit?${new URLSearchParams({ ...(entity && { entity }), ...(id && { id }) })}`,
    )
  ).entries;
export const storedProduct = async (id: string) =>
  (await backendGet<{ product: Record<string, unknown> }>(`products/${id}`))
    .product;
// Runs a Django management command against the isolated test database.
export function manage(...args: string[]) {
  return execFileSync(python, [path.join(root, "backend/manage.py"), ...args], {
    cwd: path.join(root, "backend"),
    env: backendEnv(),
    encoding: "utf8",
  });
}
