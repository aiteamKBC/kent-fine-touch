import { NextResponse } from "next/server";
import { backend } from "@/lib/backend";
import {
  currentCustomerId,
  forbidden,
  forward,
  fromThisSite,
  unauthorized,
} from "@/lib/customer-session";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string }> };

export async function GET(_request: Request, { params }: Params) {
  const customer = await currentCustomerId();
  if (!customer) return unauthorized();
  const { number } = await params;
  if (!/^\d{1,9}$/.test(number))
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  return forward(() => backend(`customers/me/orders/${number}`, { customer }));
}

export async function POST(request: Request, { params }: Params) {
  if (!fromThisSite(request)) return forbidden();
  const customer = await currentCustomerId();
  if (!customer) return unauthorized();
  const { number } = await params;
  if (!/^\d{1,9}$/.test(number))
    return NextResponse.json({ code: "not_found" }, { status: 404 });
  const body = await request.json().catch(() => null);
  if (!["edit", "cancel", "hide"].includes(body?.action))
    return NextResponse.json({ code: "invalid" }, { status: 400 });
  return forward(() =>
    backend(`customers/me/orders/${number}`, {
      method: "POST",
      customer,
      body: {
        action: body.action,
        version: body.version,
        address: body.address,
        items: body.items,
      },
    }),
  );
}
