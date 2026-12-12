import { NextResponse } from "next/server";
import { backend } from "@/lib/backend";
import { safeNext } from "@/lib/account-data";
import {
  callbackUrl,
  flowCookie,
  newFlow,
  setFlowCookie,
  siteOrigin,
} from "@/lib/google-sign-in";
export const dynamic = "force-dynamic";

// The Google button links here; the visitor is sent on to Google.
export async function GET(request: Request) {
  const next = safeNext(new URL(request.url).searchParams.get("next"));
  const flow = newFlow(next);
  try {
    const { data } = await backend<{ url: string }>("customers/google/start", {
      method: "POST",
      body: {
        redirectUri: callbackUrl(request),
        state: flow.state,
        codeChallenge: flow.challenge,
        nonce: flow.nonce,
      },
    });
    const { state, verifier, nonce } = flow;
    return setFlowCookie(
      NextResponse.redirect(data!.url),
      flowCookie,
      JSON.stringify({ state, verifier, nonce, next }),
      10,
    );
  } catch {
    return NextResponse.redirect(
      `${siteOrigin(request)}/ar/login?google=not_configured`,
    );
  }
}
