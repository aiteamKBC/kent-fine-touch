import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";

export async function POST(request: Request) {
  const hmac = new URL(request.url).searchParams.get("hmac");
  if (!hmac || !/^[a-f\d]{128}$/i.test(hmac))
    return Response.json({ code: "invalid_signature" }, { status: 403 });

  const raw = await request.text();
  if (raw.length > 262144)
    return Response.json({ code: "too_large" }, { status: 413 });
  try {
    const body: unknown = JSON.parse(raw);
    return forward(() =>
      backend(`paymob/webhook?hmac=${hmac}`, { method: "POST", body }),
    );
  } catch {
    return Response.json({ code: "invalid_payload" }, { status: 400 });
  }
}
