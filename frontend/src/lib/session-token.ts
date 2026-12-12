import { createHmac, timingSafeEqual } from "node:crypto";
import type { Role } from "./model";

// Active staff roles. The former EDITOR role was removed; tokens naming it are
// rejected outright and never mapped to another role.
export const roles: readonly Role[] = ["SUPER_ADMIN", "ADMIN"];
export const sessionLifetimeMs = 8 * 60 * 60 * 1000;

export function isRole(value: unknown): value is Role {
  return (
    typeof value === "string" && (roles as readonly string[]).includes(value)
  );
}

export function signRole(role: Role, secret: string, now = Date.now()): string {
  const value = `${role}.${now + sessionLifetimeMs}`;
  return `${value}.${createHmac("sha256", secret).update(value).digest("hex")}`;
}

export function verifyRole(
  token: string,
  secret: string,
  now = Date.now(),
): Role | null {
  const [role, expires, sig, ...rest] = token.split(".");
  if (
    rest.length ||
    !isRole(role) ||
    !Number.isFinite(Number(expires)) ||
    Number(expires) < now ||
    !sig
  )
    return null;
  const expected = createHmac("sha256", secret)
    .update(`${role}.${expires}`)
    .digest("hex");
  return sig.length === expected.length &&
    timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ? role
    : null;
}
