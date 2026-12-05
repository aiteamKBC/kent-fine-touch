import type { Role } from "./model";
export const permissions = {
  SUPER_ADMIN: [
    "products:read",
    "products:write",
    "content:write",
    "design:write",
    "orders:read",
    "customers:read",
    "payments:write",
    "reports:read",
    "staff:write",
    "technical:write",
  ],
  ADMIN: [
    "products:read",
    "products:write",
    "content:write",
    "design:write",
    "orders:read",
    "customers:read",
    "payments:write",
    "reports:read",
    "staff:limited",
  ],
  EDITOR: ["products:read", "products:write", "content:write"],
} as const;
export function can(role: Role | null, permission: string) {
  return (
    !!role && (permissions[role] as readonly string[]).includes(permission)
  );
}
