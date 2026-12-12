import { backend } from "@/lib/backend";
import {
  currentCustomerId,
  forbidden,
  forward,
  fromThisSite,
  unauthorized,
} from "@/lib/customer-session";
export const dynamic = "force-dynamic";

// The signed-in customer's saved bag and wishlist.
export async function GET() {
  const customer = await currentCustomerId();
  if (!customer) return unauthorized();
  return forward(() => backend("customers/me/bag", { customer }));
}
export async function PUT(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  const customer = await currentCustomerId();
  if (!customer) return unauthorized();
  const body = await request.json().catch(() => ({}));
  return forward(() =>
    backend("customers/me/bag", {
      method: "PUT",
      customer,
      body: { cart: body.cart, wishlist: body.wishlist },
    }),
  );
}
