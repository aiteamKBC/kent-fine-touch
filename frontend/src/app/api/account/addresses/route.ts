import { backend } from "@/lib/backend";
import {
  currentCustomerId,
  forbidden,
  forward,
  fromThisSite,
  unauthorized,
} from "@/lib/customer-session";
export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await currentCustomerId();
  if (!customer) return unauthorized();
  return forward(() => backend("customers/me/addresses", { customer }));
}
export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  const customer = await currentCustomerId();
  if (!customer) return unauthorized();
  const body = await request.json().catch(() => ({}));
  return forward(() =>
    backend("customers/me/addresses", { method: "POST", customer, body }),
  );
}
