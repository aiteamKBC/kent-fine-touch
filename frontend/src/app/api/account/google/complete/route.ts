import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backend, BackendError } from "@/lib/backend";
import {
  forbidden,
  fromThisSite,
  withCustomerCookie,
  type Customer,
} from "@/lib/customer-session";
import { pendingCookie, setFlowCookie } from "@/lib/google-sign-in";
export const dynamic = "force-dynamic";

// The password step after Google: creates (or joins) the account, signs in.
export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  const body = await request.json().catch(() => ({}));
  const pending = (await cookies()).get(pendingCookie)?.value || "";
  try {
    const { data } = await backend<{ customer: Customer }>(
      "customers/google/complete",
      {
        method: "POST",
        body: {
          pending,
          password: body.password,
          firstName: body.firstName,
          lastName: body.lastName,
        },
      },
    );
    return setFlowCookie(
      withCustomerCookie(
        NextResponse.json({ customer: data!.customer }),
        data!.customer.id,
      ),
      pendingCookie,
      "",
      0,
    );
  } catch (e) {
    if (e instanceof BackendError)
      return NextResponse.json(e.body, { status: e.status });
    throw e;
  }
}
