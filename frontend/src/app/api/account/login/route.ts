import { NextResponse } from "next/server";
import { backend, BackendError } from "@/lib/backend";
import {
  forbidden,
  fromThisSite,
  withCustomerCookie,
  type Customer,
} from "@/lib/customer-session";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  const body = await request.json().catch(() => ({}));
  try {
    const { data } = await backend<{ customer: Customer }>("customers/login", {
      method: "POST",
      body: { email: body.email, password: body.password, locale: body.locale },
    });
    return withCustomerCookie(
      NextResponse.json({ customer: data!.customer }),
      data!.customer.id,
    );
  } catch (e) {
    if (e instanceof BackendError)
      return NextResponse.json(e.body, { status: e.status });
    throw e;
  }
}
