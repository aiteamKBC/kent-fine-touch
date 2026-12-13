import { NextResponse } from "next/server";
import { backend, BackendError } from "@/lib/backend";
import {
  forbidden,
  fromThisSite,
  withCustomerCookie,
  type Customer,
} from "@/lib/customer-session";

// The emailed-code steps (confirm a new account, reset a forgotten password).
// Fields are passed through by name; a reply that carries a customer signs
// that customer in. Backend errors keep their body (code, wait, verification).
export function codeRoute(route: string, fields: string[]) {
  return async function POST(request: Request) {
    if (!fromThisSite(request)) return forbidden();
    const raw = await request.json().catch(() => ({}));
    const body = Object.fromEntries(
      fields.map((f) => [f, typeof raw?.[f] === "string" ? raw[f] : ""]),
    );
    try {
      const { data } = await backend<{ customer?: Customer }>(route, {
        method: "POST",
        body,
      });
      const customer = data?.customer;
      const response = NextResponse.json(data ?? {}, {
        headers: { "Cache-Control": "no-store" },
      });
      return customer ? withCustomerCookie(response, customer.id) : response;
    } catch (e) {
      if (e instanceof BackendError)
        return NextResponse.json(e.body, { status: e.status });
      throw e;
    }
  };
}
