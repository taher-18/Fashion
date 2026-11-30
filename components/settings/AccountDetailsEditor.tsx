"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { updateDisplayNameAction } from "@/app/(app)/settings/actions";
import { accountApi } from "@/lib/client/api";

const input = "h-12 w-full rounded-xl border border-neutral-300 bg-white px-4 text-base dark:border-neutral-700 dark:bg-neutral-900";

export default function AccountDetailsEditor({ displayName, email }: { displayName: string; email: string }) {
  const router = useRouter();
  const [name, setName] = useState(displayName);
  const [currentEmail, setCurrentEmail] = useState(email);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState<null | "name" | "credentials">(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function saveName() {
    setBusy("name");
    setError(null);
    setNotice(null);
    try {
      const result = await updateDisplayNameAction(name);
      if (result.error) setError(result.error);
      else {
        setName(name.trim());
        setNotice("Name saved.");
        router.refresh();
      }
    } catch (e) {
      setError((e as Error).message || "Couldn't save your name.");
    }
    setBusy(null);
  }

  async function saveCredentials() {
    if (!currentPassword) {
      setError("Enter your current password first.");
      return;
    }
    if (!newEmail.trim() && !newPassword) {
      setError("Enter a new email or password.");
      return;
    }
    setBusy("credentials");
    setError(null);
    setNotice(null);
    try {
      const result = await accountApi.updateCredentials({
        current_password: currentPassword,
        ...(newEmail.trim() ? { email: newEmail.trim() } : {}),
        ...(newPassword ? { password: newPassword } : {}),
      });
      setCurrentEmail(result.email);
      setCurrentPassword("");
      setNewEmail("");
      setNewPassword("");
      setNotice("Sign-in details saved.");
      router.refresh();
    } catch (e) {
      setError((e as Error).message || "Couldn't update sign-in details.");
    }
    setBusy(null);
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-neutral-200 p-4 dark:border-neutral-800">
      <div>
        <label htmlFor="account-name" className="mb-2 block text-sm font-semibold">Display name</label>
        <div className="flex gap-2">
          <input id="account-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} className={input} />
          <button type="button" onClick={saveName} disabled={busy !== null || !name.trim()} className="inline-flex h-12 min-w-24 items-center justify-center gap-2 rounded-xl border border-neutral-300 px-3 text-sm font-semibold disabled:opacity-50 dark:border-neutral-700">
            {busy === "name" && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            Save
          </button>
        </div>
      </div>

      <div className="border-t border-neutral-200 pt-4 dark:border-neutral-800">
        <h3 className="text-sm font-semibold">Email and password</h3>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">Current email: {currentEmail}. Your current password is needed to change either one.</p>
        <div className="mt-4 flex flex-col gap-3">
          <label className="text-sm font-medium">
            Current password
            <input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className={`${input} mt-2`} />
          </label>
          <label className="text-sm font-medium">
            New email <span className="font-normal text-neutral-500">(optional)</span>
            <input type="email" autoComplete="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} className={`${input} mt-2`} />
          </label>
          <label className="text-sm font-medium">
            New password <span className="font-normal text-neutral-500">(optional, at least 8 characters)</span>
            <input type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={`${input} mt-2`} />
          </label>
          <button type="button" onClick={saveCredentials} disabled={busy !== null} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-neutral-900 text-sm font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900">
            {busy === "credentials" && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            {busy === "credentials" ? "Saving…" : "Save sign-in details"}
          </button>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Email changes take effect immediately. This version doesn&apos;t send confirmation emails.</p>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {notice && <p role="status" className="text-sm text-green-700 dark:text-green-400">{notice}</p>}
    </div>
  );
}
