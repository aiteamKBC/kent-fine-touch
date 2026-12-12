import { NextResponse } from "next/server";
import {
  forbidden,
  fromThisSite,
  withCustomerCookie,
} from "@/lib/customer-session";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  return withCustomerCookie(NextResponse.json({ ok: true }), null);
}
