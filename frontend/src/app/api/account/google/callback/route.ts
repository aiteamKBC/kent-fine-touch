import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backend, BackendError } from "@/lib/backend";
import { withCustomerCookie, type Customer } from "@/lib/customer-session";
import {
  callbackUrl,
  flowCookie,
  pendingCookie,
  readFlow,
  setFlowCookie,
  siteOrigin,
} from "@/lib/google-sign-in";
export const dynamic = "force-dynamic";

type Answer =
  | { status: "signed_in"; customer: Customer }
  | { status: "password"; pending: string };

// Google sends the visitor back here with a code (or an error).
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const origin = siteOrigin(request);
  const flow = readFlow((await cookies()).get(flowCookie)?.value);
  const go = (path: string) =>
    setFlowCookie(NextResponse.redirect(`${origin}${path}`), flowCookie, "", 0);
  const fail = (code: string) => go(`/ar/login?google=${code}`);
  if (!flow || params.get("state") !== flow.state) return fail("expired");
  if (params.get("error") || !params.get("code")) return fail("cancelled");
  const query = flow.next ? `&next=${flow.next}` : "";
  try {
    const { data } = await backend<Answer>("customers/google/callback", {
      method: "POST",
      body: {
        code: params.get("code"),
        codeVerifier: flow.verifier,
        redirectUri: callbackUrl(request),
        nonce: flow.nonce,
      },
    });
    if (data!.status === "signed_in")
      return withCustomerCookie(
        go(`/ar/${flow.next || "account"}`),
        data!.customer.id,
      );
    return setFlowCookie(
      go(`/ar/register?google=complete${query}`),
      pendingCookie,
      data!.pending,
      15,
    );
  } catch (e) {
    const code =
      e instanceof BackendError && typeof e.body.code === "string"
        ? e.body.code
        : "google_failed";
    return fail(code);
  }
}
