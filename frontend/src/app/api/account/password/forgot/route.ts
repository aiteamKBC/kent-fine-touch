import { codeRoute } from "@/lib/account-codes";
export const dynamic = "force-dynamic";

// Emails a code for choosing a new password.
export const POST = codeRoute("customers/password/forgot", ["email", "locale"]);
