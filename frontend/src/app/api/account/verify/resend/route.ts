import { codeRoute } from "@/lib/account-codes";
export const dynamic = "force-dynamic";

// Sends a new confirmation code.
export const POST = codeRoute("customers/verify/resend", ["email", "locale"]);
