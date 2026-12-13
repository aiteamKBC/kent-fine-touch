import { codeRoute } from "@/lib/account-codes";
export const dynamic = "force-dynamic";

// Sets a new password with the emailed code and signs the customer in.
export const POST = codeRoute("customers/password/reset", [
  "email",
  "code",
  "password",
]);
