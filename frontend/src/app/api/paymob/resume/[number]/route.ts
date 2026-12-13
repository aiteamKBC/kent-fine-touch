import { backend } from "@/lib/backend";
import { currentCustomerId } from "@/lib/customer-session";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ number: string }> },
) {
  const { number } = await params;
  const locale =
    new URL(request.url).searchParams.get("lang") === "en" ? "en" : "ar";
  if (!/^\d{1,9}$/.test(number)) return new Response(null, { status: 404 });
  const customer = await currentCustomerId();
  const fallback = `/${locale}/order-confirmation?number=${number}`;
  const { data } = customer
    ? await backend<{ checkoutUrl: string | null }>(`paymob/resume/${number}`, {
        customer,
      }).catch(() => ({ data: null }))
    : { data: null };
  return new Response(null, {
    status: 303,
    headers: {
      Location: data?.checkoutUrl || fallback,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
