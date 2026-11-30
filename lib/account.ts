export const ACCOUNT_DELETION_GRACE_DAYS = 30;

export function isDeletionExpired(deletionRequestedAt: string | null, now = Date.now()): boolean {
  if (!deletionRequestedAt) return false;
  return Date.parse(deletionRequestedAt) + ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000 <= now;
}
