import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backend, BackendError, serviceToken } from "./backend";

// Store customer sessions: an HttpOnly cookie holding the customer ID, an
// expiry and an HMAC signature. The key is derived from the backend service
// secret (or KENT_SESSION_SECRET), so sessions survive server restarts and
// the cookie cannot be forged or altered by the browser.
export const customerCookie = "kent-customer";
const lifetimeMs = 30 * 24 * 60 * 60 * 1000;

const key = () =>
  createHash("sha256")
    .update(
      `customer-session:${process.env.KENT_SESSION_SECRET || serviceToken()}`,
    )
    .digest();

export function signCustomer(id: string, now = Date.now()) {
  const value = `${id}.${now + lifetimeMs}`;
  return `${value}.${createHmac("sha256", key()).update(value).digest("hex")}`;
}
export function verifyCustomer(token: string, now = Date.now()) {
  const [id, expires, sig, ...rest] = token.split(".");
  if (
    rest.length ||
    !/^[0-9a-f-]{36}$/.test(id || "") ||
    !(Number(expires) > now) ||
    !sig
  )
    return null;
  const expected = createHmac("sha256", key())
    .update(`${id}.${expires}`)
    .digest("hex");
  return sig.length === expected.length &&
    timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ? id
    : null;
}
export async function currentCustomerId() {
  return verifyCustomer((await cookies()).get(customerCookie)?.value || "");
}
export function withCustomerCookie(response: NextResponse, id: string | null) {
  response.cookies.set(customerCookie, id ? signCustomer(id) : "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: id ? lifetimeMs / 1000 : 0,
  });
  return response;
}

// Mutations from the storefront must come from this site (CSRF defence in
// addition to SameSite cookies).
export function fromThisSite(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export type Customer = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  emailVerified: boolean;
  createdAt: string;
};
// The signed-in customer, or null (signed out, or the account is gone).
export async function currentCustomer(): Promise<Customer | null> {
  const id = await currentCustomerId();
  if (!id) return null;
  try {
    const { data } = await backend<{ customer: Customer }>("customers/me", {
      customer: id,
    });
    return data!.customer;
  } catch (e) {
    if (e instanceof BackendError && (e.status === 401 || e.status === 403))
      return null;
    throw e;
  }
}

// Route helper: forwards a backend answer (or error) as JSON.
export async function forward<T>(
  call: () => Promise<{ data: T | null }>,
  status = 200,
) {
  try {
    const { data } = await call();
    return NextResponse.json(data, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    if (e instanceof BackendError)
      return NextResponse.json(
        {
          error: e.message,
          code: e.body.code,
          fields: e.body.fields,
          ...e.body,
        },
        { status: e.status },
      );
    throw e;
  }
}
export const unauthorized = () =>
  NextResponse.json(
    { error: "Sign in first / سجّل الدخول أولًا", code: "signed_out" },
    { status: 401 },
  );
export const forbidden = () =>
  NextResponse.json({ error: "Forbidden / غير مسموح" }, { status: 403 });
