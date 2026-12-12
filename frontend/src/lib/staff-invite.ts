// The shape of a staff invitation link: "<id>.<64 hex characters>".
export const validInviteToken = (token: string) =>
  /^\d{1,12}\.[0-9a-f]{64}$/.test(token);
