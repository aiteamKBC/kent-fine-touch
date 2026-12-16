// The administration's pages. Their data comes from the loaders in routes.tsx.
import { useLoaderData } from "react-router";
import Admin from "@/components/admin";
import { StaffInvite, type InviteState } from "@/components/staff-invite";
import type { AdminProps } from "@/routes";
import { Title } from "./title";

export function AdminRoute() {
  const props = useLoaderData() as AdminProps;
  return (
    <>
      <Title value="لوحة الإدارة | Kent Fine Touch" />
      <Admin {...props} />
    </>
  );
}

export function InviteRoute() {
  const { token, state } = useLoaderData() as { token: string; state: InviteState };
  return (
    <>
      <Title value="دعوة إلى لوحة الإدارة · Kent Fine Touch" />
      <StaffInvite token={token} state={state} />
    </>
  );
}

