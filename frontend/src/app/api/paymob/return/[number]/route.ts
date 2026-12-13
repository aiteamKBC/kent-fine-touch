export async function GET(
  request: Request,
  { params }: { params: Promise<{ number: string }> },
) {
  const { number } = await params;
  const locale =
    new URL(request.url).searchParams.get("lang") === "en" ? "en" : "ar";
  if (!/^\d{1,9}$/.test(number)) return new Response(null, { status: 404 });
  // A browser return only locates the order. Payment status comes from Django.
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/${locale}/order-confirmation?number=${number}&paymob=return`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
