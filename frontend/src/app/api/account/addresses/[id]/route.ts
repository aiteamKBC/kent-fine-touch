import { backend } from "@/lib/backend";
import {
  currentCustomerId,
  forbidden,
  forward,
  fromThisSite,
  unauthorized,
} from "@/lib/customer-session";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };
async function call(
  request: Request,
  { params }: Params,
  method: "PUT" | "DELETE",
) {
  if (!fromThisSite(request)) return forbidden();
  const customer = await currentCustomerId();
  if (!customer) return unauthorized();
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) return forbidden();
  const body =
    method === "PUT" ? await request.json().catch(() => ({})) : undefined;
  return forward(() =>
    backend(`customers/me/addresses/${id}`, { method, customer, body }),
  );
}
export const PUT = (r: Request, p: Params) => call(r, p, "PUT");
export const DELETE = (r: Request, p: Params) => call(r, p, "DELETE");
