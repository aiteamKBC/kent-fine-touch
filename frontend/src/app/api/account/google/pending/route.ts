import { cookies } from "next/headers";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { pendingCookie } from "@/lib/google-sign-in";
export const dynamic = "force-dynamic";

// The Google identity waiting for a password: email and name to show.
export async function GET() {
  const pending = (await cookies()).get(pendingCookie)?.value || "";
  return forward(() =>
    backend("customers/google/pending", { method: "POST", body: { pending } }),
  );
}
