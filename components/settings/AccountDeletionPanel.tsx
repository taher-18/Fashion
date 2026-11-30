"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@/lib/account";

export default function AccountDeletionPanel({ requestedAt }: { requestedAt: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestDeletion() {
    if (!window.confirm(`Your account and closet will be permanently deleted after ${ACCOUNT_DELETION_GRACE_DAYS} days. Sign in again before then to cancel. Continue?`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/account/delete", { method: "POST" });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Couldn't schedule account deletion.");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const deleteAfter = requestedAt
    ? new Date(Date.parse(requestedAt) + ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000)
    : null;

  return (
    <div className="rounded-2xl border border-neutral-200 p-4 dark:border-neutral-800">
      {deleteAfter ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          Your account is scheduled for deletion after{" "}
          <time dateTime={deleteAfter.toISOString()}>
            {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(deleteAfter)}
          </time>
          . Sign in again before then to cancel.
        </p>
      ) : (
        <>
          <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">
            Your account and closet are deleted after a 30-day grace period. Signing in again during that time cancels the request.
          </p>
          <button
            type="button"
            onClick={() => void requestDeletion()}
            disabled={busy}
            className="inline-flex h-11 items-center rounded-xl border border-red-300 px-4 text-sm font-semibold text-red-700 disabled:opacity-50 dark:border-red-900 dark:text-red-400"
          >
            {busy ? "Scheduling…" : "Delete account"}
          </button>
        </>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
