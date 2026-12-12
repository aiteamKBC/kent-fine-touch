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
  return forward(() => backend("customers/me", { customer }));
}
export async function PUT(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  const customer = await currentCustomerId();
  if (!customer) return unauthorized();
  const body = await request.json().catch(() => ({}));
  return forward(() =>
    backend("customers/me", {
      method: "PUT",
      customer,
      body: {
        firstName: body.firstName,
        lastName: body.lastName,
        phone: body.phone,
      },
    }),
  );
}
