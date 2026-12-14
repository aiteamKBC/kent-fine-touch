import { backend } from "@/lib/backend";
import {
  currentCustomerId,
  forbidden,
  forward,
  fromThisSite,
  unauthorized,
} from "@/lib/customer-session";
export const dynamic = "force-dynamic";

// The signed-in customer's saved bag and wishlist. The store asks on every
// page; it sends X-Kent-Guest-Ok so a visitor who is not signed in gets a
// quiet 204 instead of a 401 that browsers log as a console error.
export async function GET(request: Request) {
  const customer = await currentCustomerId();
  if (!customer)
    return request.headers.get("x-kent-guest-ok") === "1"
      ? new Response(null, { status: 204 })
      : unauthorized();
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
