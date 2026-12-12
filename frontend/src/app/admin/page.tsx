import { adminCatalog, adminCollections } from "@/lib/data";
import { currentStaff, staffAccess } from "@/lib/auth";
import { can } from "@/lib/permissions";
import Admin from "@/components/admin";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Product administration",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const { section } = await searchParams;
  const [access, staff] = await Promise.all([staffAccess(), currentStaff()]);
  return (
    <Admin
      role={access?.role ?? null}
      permissions={access ? [...access.permissions] : []}
      staff={
        staff && {
          name: staff.name,
          username: staff.username,
          email: staff.email,
        }
      }
      products={can(access, "products:read") ? await adminCatalog() : []}
      collections={can(access, "products:read") ? await adminCollections() : []}
      initialSection={typeof section === "string" ? section : undefined}
    />
  );
}
