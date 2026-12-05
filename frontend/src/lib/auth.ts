import "server-only";
import { cookies, headers } from "next/headers";
import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import type { Role } from "./model";
const globalAuth = globalThis as typeof globalThis & {
  kentPreviewSecret?: string;
};
const secret = (globalAuth.kentPreviewSecret ??=
  randomBytes(32).toString("hex"));
export const roles: Role[] = ["SUPER_ADMIN", "ADMIN", "EDITOR"];
export function isLocalHost(host: string) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}
export function signRole(role: Role) {
  const value = `${role}.${Date.now() + 8 * 60 * 60 * 1000}`;
  return `${value}.${createHmac("sha256", secret).update(value).digest("hex")}`;
}
export function verifyRole(token: string): Role | null {
  const [role, expires, sig] = token.split(".");
  if (
    !roles.includes(role as Role) ||
    !Number.isFinite(Number(expires)) ||
    Number(expires) < Date.now() ||
    !sig
  )
    return null;
  const expected = createHmac("sha256", secret)
    .update(`${role}.${expires}`)
    .digest("hex");
  return sig.length === expected.length &&
    timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ? (role as Role)
    : null;
}
export async function previewRole() {
  if (process.env.NODE_ENV !== "development") return null;
  const h = await headers();
  if (!isLocalHost(h.get("host") || "")) return null;
  return verifyRole((await cookies()).get("kent-preview")?.value || "");
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") || "";
  if (!origin || !isLocalHost(host)) return false;
  try {
    const parsed = new URL(origin);
    return (
      parsed.host === host && parsed.protocol === new URL(request.url).protocol
    );
  } catch {
    return false;
  }
}
