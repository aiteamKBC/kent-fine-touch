import { redirect } from "next/navigation";
import { cookies } from "next/headers";
export default async function Page() {
  redirect(
    (await cookies()).get("kent-locale")?.value === "en" ? "/en" : "/ar",
  );
}
