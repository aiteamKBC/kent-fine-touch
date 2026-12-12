import { backend } from "@/lib/backend";
import {
  currentCustomerId,
  forward,
  unauthorized,
} from "@/lib/customer-session";
export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await currentCustomerId();
  if (!customer) return unauthorized();
  return forward(() => backend("customers/me/orders", { customer }));
}
