import "server-only";
import { cookies, headers } from "next/headers";
import { randomBytes } from "node:crypto";
import { cache } from "react";
import { backend, staffIdFromCookie } from "./backend";
import type { Role } from "./model";
import { permissions as rolePermissions, type Access } from "./permissions";
import {
  isRole,
  roles,
  signRole as signToken,
  verifyRole as verifyToken,
} from "./session-token";
const globalAuth = globalThis as typeof globalThis & {
  kentPreviewSecret?: string;
};
const secret = (globalAuth.kentPreviewSecret ??=
  randomBytes(32).toString("hex"));
export { isRole, roles };
export function isLocalHost(host: string) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}
export function signRole(role: Role) {
  return signToken(role, secret);
}
// Sessions for removed roles (such as a former EDITOR cookie) verify as null:
// the visitor is treated as signed out and is never promoted.
export function verifyRole(token: string): Role | null {
  return verifyToken(token, secret);
}
export type StaffMember = {
  id: number;
  username: string;
  name: string;
  email: string;
  role: Role;
  // Exactly what this person may do (role plus the sections granted to an
  // Admin), computed by the backend.
  permissions: string[];
};
// The signed-in staff account (verified with the backend on every request,
// so a deactivated account or a changed role applies at once).
export const currentStaff = cache(async (): Promise<StaffMember | null> => {
  const id = await staffIdFromCookie();
  if (!id) return null;
  try {
    const { data } = await backend<{ staff: StaffMember }>("staff/me", {
      role: "ADMIN",
    });
    return data!.staff.id === id && isRole(data!.staff.role)
      ? data!.staff
      : null;
  } catch {
    return null;
  }
});
// The staff role for this request: a real staff account, otherwise (local
// development only) the role chosen in the development preview.
export async function previewRole(): Promise<Role | null> {
  const staff = await currentStaff();
  if (staff) return staff.role;
  return developmentPreviewRole();
}
// What this request's staff member may do: a real account's own permissions,
// otherwise (local development only) the preview role's full set.
export async function staffAccess(): Promise<Access | null> {
  const staff = await currentStaff();
  if (staff) return { role: staff.role, permissions: staff.permissions ?? [] };
  const role = await developmentPreviewRole();
  return role ? { role, permissions: rolePermissions[role] } : null;
}
export async function developmentPreviewRole() {
  if (process.env.NODE_ENV !== "development") return null;
  const h = await headers();
  if (!isLocalHost(h.get("host") || "")) return null;
  return verifyRole((await cookies()).get("kent-preview")?.value || "");
}
// Staff mutations must come from this site.
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") || "";
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return (
      parsed.host === host && parsed.protocol === new URL(request.url).protocol
    );
  } catch {
    return false;
  }
}
