"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function RegisterForm() {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName,
          email,
          password,
          age_confirmed: ageConfirmed,
        }),
      });
      if (res.ok) {
        window.location.replace("/");
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Couldn't create your account");
    } catch {
      setError("Can't reach the server");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <label htmlFor="display-name" className="text-sm font-medium">Your name</label>
      <input
        id="display-name"
        autoComplete="name"
        required
        maxLength={60}
        value={displayName}
        onChange={(e) => setDisplayName(e.target.value)}
        className="h-12 rounded-xl border border-neutral-300 bg-white px-4 text-base outline-none focus:border-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:focus:border-neutral-300"
      />

      <label htmlFor="email" className="text-sm font-medium">Email</label>
      <input
        id="email"
        type="email"
        autoComplete="email"
        required
        maxLength={254}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="h-12 rounded-xl border border-neutral-300 bg-white px-4 text-base outline-none focus:border-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:focus:border-neutral-300"
      />

      <label htmlFor="password" className="text-sm font-medium">Password</label>
      <input
        id="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="h-12 rounded-xl border border-neutral-300 bg-white px-4 text-base outline-none focus:border-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:focus:border-neutral-300"
      />
      <p className="-mt-2 text-xs text-neutral-500 dark:text-neutral-400">Use at least 8 characters.</p>

      <label className="flex min-h-11 items-start gap-3 text-sm text-neutral-600 dark:text-neutral-300">
        <input
          type="checkbox"
          checked={ageConfirmed}
          onChange={(e) => setAgeConfirmed(e.target.checked)}
          required
          className="mt-0.5 size-5 shrink-0"
        />
        <span>I confirm I’m at least 13 years old.</span>
      </label>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button
        type="submit"
        disabled={busy || !ageConfirmed}
        className="mt-2 h-12 rounded-xl bg-neutral-900 text-base font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900"
      >
        {busy ? "Creating account…" : "Create account"}
      </button>
      <p className="mt-2 text-center text-sm text-neutral-500 dark:text-neutral-400">
        Already have an account? <Link href="/login" className="font-semibold text-neutral-900 underline dark:text-white">Sign in</Link>
      </p>
    </form>
  );
}
