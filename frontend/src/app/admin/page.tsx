import { allProducts } from "@/lib/data";
import { previewRole } from "@/lib/auth";
import { can } from "@/lib/permissions";
import Admin from "@/components/admin";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Product administration",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const role = await previewRole();
  return (
    <Admin
      role={role}
      development={process.env.NODE_ENV === "development"}
      products={
        can(role, "products:read")
          ? (await allProducts()).filter((p) => !p.deletedAt)
          : []
      }
    />
  );
}
