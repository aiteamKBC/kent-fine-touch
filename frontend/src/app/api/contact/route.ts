import { backend } from "@/lib/backend";
import { forbidden, forward, fromThisSite } from "@/lib/customer-session";
export const dynamic = "force-dynamic";

// A message from the Contact us form; staff read it in Admin › Messages.
export async function POST(request: Request) {
  if (!fromThisSite(request)) return forbidden();
  const body = await request.json().catch(() => ({}));
  const field = (key: string) =>
    typeof body[key] === "string" ? body[key] : "";
  return forward(() =>
    backend("contact", {
      method: "POST",
      body: {
        name: field("name"),
        email: field("email"),
        phone: field("phone"),
        country: field("country"),
        message: field("message"),
        website: field("website"),
      },
    }),
  );
}
