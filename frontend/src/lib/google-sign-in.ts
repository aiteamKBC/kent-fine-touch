import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

// Sign in with Google, storefront side. The visitor's browser goes to Google
// and back to /api/account/google/callback; the code goes to the Django
// backend, which holds the client secret and checks the identity. Two
// short-lived HttpOnly cookies, scoped to these routes, carry the flow:
//   kent-google-flow     state, PKCE verifier, nonce and where to go next
//   kent-google-pending  the signed "choose a password" step from the backend
export const flowCookie = "kent-google-flow";
export const pendingCookie = "kent-google-pending";
const cookiePath = "/api/account/google";

export type Flow = {
  state: string;
  verifier: string;
  nonce: string;
  next: string;
};

const random = () => randomBytes(32).toString("base64url");
export function newFlow(next: string): Flow & { challenge: string } {
  const verifier = random();
  return {
    state: random(),
    verifier,
    nonce: random(),
    next,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}

// The address the visitor used. Google also checks the callback address
// against the list registered in Google Cloud.
export function siteOrigin(request: Request) {
  return new URL(request.url).origin;
}
export const callbackUrl = (request: Request) =>
  `${siteOrigin(request)}${cookiePath}/callback`;

export function setFlowCookie(
  response: NextResponse,
  name: string,
  value: string,
  minutes: number,
) {
  response.cookies.set(name, value, {
    httpOnly: true,
    // Lax: sent on the top-level navigation back from Google.
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: cookiePath,
    maxAge: value ? minutes * 60 : 0,
  });
  return response;
}

export function readFlow(value: string | undefined): Flow | null {
  try {
    const flow = JSON.parse(value || "");
    return typeof flow?.state === "string" &&
      typeof flow.verifier === "string" &&
      typeof flow.nonce === "string"
      ? { ...flow, next: typeof flow.next === "string" ? flow.next : "" }
      : null;
  } catch {
    return null;
  }
}
