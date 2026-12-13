import { codeRoute } from "@/lib/account-codes";
export const dynamic = "force-dynamic";

// Confirms a new account with the emailed code and signs it in.
export const POST = codeRoute("customers/verify", ["email", "code"]);
