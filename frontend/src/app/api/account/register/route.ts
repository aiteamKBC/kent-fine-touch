import { NextResponse } from "next/server";
import { backend, BackendError } from "@/lib/backend";
import {
  forbidden,
  fromThisSite,
  withCustomerCookie,
  type Customer,
} from "@/lib/customer-session";
export const dynamic = "force-dynamic";

// Creates a store account; it is signed in once its email is confirmed.
// Passwords go to the backend only.
export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  const body = await request.json().catch(() => ({}));
  try {
    const { data } = await backend<{ customer?: Customer }>(
      "customers/register",
      {
        method: "POST",
        body: {
          email: body.email,
          password: body.password,
          firstName: body.firstName,
          lastName: body.lastName,
          phone: body.phone,
          locale: body.locale,
        },
      },
    );
    // A new email address first needs the emailed code: no sign-in yet.
    if (!data?.customer) return NextResponse.json(data, { status: 202 });
    return withCustomerCookie(
      NextResponse.json({ customer: data.customer }, { status: 201 }),
      data.customer.id,
    );
  } catch (e) {
    if (e instanceof BackendError)
      return NextResponse.json(e.body, { status: e.status });
    throw e;
  }
}
