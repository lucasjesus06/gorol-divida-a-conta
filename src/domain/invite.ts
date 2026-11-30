/**
 * Someone with an account who is added to an outing gets an invite and answers it, instead of being put in with the
 * name the owner typed. Cancelling an invite removes the place altogether, so it has no status of its own.
 */
export const inviteStatuses = ["pending", "accepted", "declined"] as const;
export type InviteStatus = (typeof inviteStatuses)[number];

/** The name an account holder shows in an outing once they accept: the nickname they chose, otherwise the account name. */
export function accountOutingName(account: { displayName: string; nickname: string | null }): string {
  return account.nickname && account.nickname.trim() !== "" ? account.nickname.trim() : account.displayName;
}
