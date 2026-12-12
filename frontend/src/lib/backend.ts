import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { NextResponse } from "next/server";
import type { Role } from "./model";
import type { Access } from "./permissions";

// Server-side client for the Django API (backend/). The service token never
// reaches browsers: only this server module sends it.
//   KENT_BACKEND_URL   default http://127.0.0.1:8000
//   KENT_SERVICE_TOKEN default: database/local/.service-token (development,
//                      created by the Django backend on first start)
const baseUrl = (
  process.env.KENT_BACKEND_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

let token: string | undefined;
export function serviceToken() {
  if (token) return token;
  token = process.env.KENT_SERVICE_TOKEN;
  if (!token) {
    try {
      token = readFileSync(
        path.join(process.cwd(), "../database/local/.service-token"),
        "utf8",
      ).trim();
    } catch {
      throw new BackendError(
        "Backend is not configured. Start it with npm.cmd run backend:dev. / الخادم الخلفي غير مُعد.",
        503,
      );
    }
  }
  return token;
}

export class BackendError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function backend<T>(
  route: string,
  {
    method = "GET",
    body,
    role: who,
    customer,
    etag,
  }: {
    method?: "GET" | "PUT" | "POST" | "DELETE";
    body?: unknown;
    // The staff member: a role, or their full access (only the role is sent;
    // the backend recomputes a signed-in account's permissions itself).
    role?: Role | Access | null;
    // Signed-in store customer, verified from the session cookie.
    customer?: string | null;
    etag?: string;
  } = {},
): Promise<{ data: T | null; etag: string | null; notModified: boolean }> {
  const role = who && typeof who === "object" ? who.role : who;
  let response: Response;
  const staffSession = role ? await staffSessionFromCookie() : null;
  try {
    response = await fetch(`${baseUrl}/api/v1/${route}`, {
      method,
      cache: "no-store",
      headers: {
        Authorization: `Service ${serviceToken()}`,
        Accept: "application/json",
        ...(role ? { "X-Kent-Staff-Role": role } : {}),
        // A real staff account: the backend takes the role (and the name for
        // the audit history) from the account itself.
        ...(role && staffSession
          ? {
              "X-Kent-Staff-Id": String(staffSession.id),
              "X-Kent-Staff-Session": staffSession.session,
            }
          : {}),
        ...(customer ? { "X-Kent-Customer": customer } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(etag ? { "If-None-Match": etag } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new BackendError(
      "The backend is not reachable. Start it with npm.cmd run backend:dev. / تعذر الوصول إلى الخادم الخلفي.",
      503,
    );
  }
  if (response.status === 304)
    return { data: null, etag: etag ?? null, notModified: true };
  const data = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!response.ok)
    throw new BackendError(
      typeof data.error === "string"
        ? data.error
        : `Backend error ${response.status}`,
      response.status,
      data,
    );
  return {
    data: data as T,
    etag: response.headers.get("etag"),
    notModified: false,
  };
}

// Cached GET revalidated with ETags: unchanged data costs one tiny request.
// Writes made from anywhere (other servers, imports) are picked up at once.
export function revalidatingCache<T>(route: string) {
  let cached: { etag: string | null; value: T } | null = null;
  return {
    async get(): Promise<T> {
      const result = await backend<T>(route, {
        etag: cached?.etag ?? undefined,
      });
      if (result.notModified && cached) return cached.value;
      cached = { etag: result.etag, value: result.data as T };
      return cached.value;
    },
    clear() {
      cached = null;
    },
  };
}

// ---------- Staff sessions ----------
// HttpOnly cookie holding the staff account ID, the account's session key,
// an expiry and an HMAC signature (key derived from the service secret, never
// sent to browsers). The session key comes from Django and changes with the
// password, so a password change ends the other open sessions.
export const staffCookie = "kent-staff";
export const staffLifetimeMs = 8 * 60 * 60 * 1000;
const staffKey = () =>
  createHash("sha256")
    .update(
      `staff-session:${process.env.KENT_SESSION_SECRET || serviceToken()}`,
    )
    .digest();
export function signStaff(id: number, session: string, now = Date.now()) {
  const value = `${id}.${session}.${now + staffLifetimeMs}`;
  return `${value}.${createHmac("sha256", staffKey()).update(value).digest("hex")}`;
}
export function verifyStaff(
  token: string,
  now = Date.now(),
): { id: number; session: string } | null {
  const [id, session, expires, sig, ...rest] = token.split(".");
  if (
    rest.length ||
    !/^\d{1,12}$/.test(id || "") ||
    !/^[0-9a-f]{16,128}$/.test(session || "") ||
    !(Number(expires) > now) ||
    !sig
  )
    return null;
  const expected = createHmac("sha256", staffKey())
    .update(`${id}.${session}.${expires}`)
    .digest("hex");
  return sig.length === expected.length &&
    timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ? { id: Number(id), session }
    : null;
}
export async function staffSessionFromCookie() {
  try {
    const { cookies } = await import("next/headers");
    return verifyStaff((await cookies()).get(staffCookie)?.value || "");
  } catch {
    return null; // outside a request
  }
}
export async function staffIdFromCookie(): Promise<number | null> {
  return (await staffSessionFromCookie())?.id ?? null;
}
// Sets the staff session cookie on a response (sign-in, accepting an
// invitation, or after changing one's own password).
export function setStaffCookie(
  response: NextResponse,
  id: number,
  session: string,
) {
  response.cookies.set(staffCookie, signStaff(id, session), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: staffLifetimeMs / 1000,
  });
}
