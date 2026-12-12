import { backend, BackendError } from "@/lib/backend";
import { validInviteToken } from "@/lib/staff-invite";
import { StaffInvite, type InviteState } from "@/components/staff-invite";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "دعوة إلى لوحة الإدارة · Kent Fine Touch",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// The page a new staff member opens from their invitation link.
export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  let state: InviteState = { kind: "invalid" };
  if (validInviteToken(token)) {
    try {
      const { data } = await backend<{
        invitation: {
          email: string;
          role: "ADMIN" | "SUPER_ADMIN";
          invitedBy: string;
        };
      }>(`staff/invite/${token}`);
      state = { kind: "open", ...data!.invitation };
    } catch (e) {
      const code = e instanceof BackendError ? e.body.code : null;
      state =
        code === "used" || code === "revoked"
          ? { kind: code }
          : e instanceof BackendError && e.status === 404
            ? { kind: "invalid" }
            : { kind: "unavailable" };
    }
  }
  return <StaffInvite token={token} state={state} />;
}
