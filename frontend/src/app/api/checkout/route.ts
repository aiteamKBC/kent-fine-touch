import { NextResponse } from "next/server";
import { backend } from "@/lib/backend";
import {
  currentCustomerId,
  forbidden,
  forward,
  fromThisSite,
  unauthorized,
} from "@/lib/customer-session";
import { OrderFileError, storeLogo } from "@/lib/media/order-files";
export const dynamic = "force-dynamic";

type Line = {
  variantId: unknown;
  quantity: unknown;
  personalization?: Record<string, unknown>;
};

// Places an order for the signed-in customer: buying needs an account. Only
// variant IDs, quantities and personalization go to the backend, which
// prices everything itself.
export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  const customer = await currentCustomerId();
  if (!customer) return unauthorized();
  const body = await request.json().catch(() => null);
  if (!body || !Array.isArray(body.items) || body.items.length > 50)
    return NextResponse.json(
      { error: "Invalid cart / سلة غير صالحة", code: "cart" },
      { status: 400 },
    );
  let items;
  try {
    items = await Promise.all(
      (body.items as Line[]).map(async (line) => {
        const personalization: Record<string, string> = {};
        for (const [k, v] of Object.entries(line.personalization || {}))
          if (typeof v === "string" && v)
            personalization[k] = k === "logo" ? await storeLogo(v) : v;
        return {
          variantId: line.variantId,
          quantity: line.quantity,
          personalization,
        };
      }),
    );
  } catch (e) {
    if (e instanceof OrderFileError)
      return NextResponse.json(
        { error: e.message, code: "personalization" },
        { status: 400 },
      );
    throw e;
  }
  return forward(
    () =>
      backend("checkout", {
        method: "POST",
        customer,
        body: {
          items,
          address: body.address,
          saveAddress: Boolean(body.saveAddress),
          paymentMethod: body.paymentMethod,
          notes: body.notes,
          idempotencyKey: body.idempotencyKey,
        },
      }),
    201,
  );
}
