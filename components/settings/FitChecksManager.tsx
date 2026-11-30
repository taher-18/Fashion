"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Trash2 } from "lucide-react";
import { fitCheckApi } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import type { RateResult } from "@/lib/ai/schemas";

export type FitCheckView = {
  id: string;
  photoUrl: string | null;
  result: RateResult;
  createdAt: string;
};

export default function FitChecksManager({ initialChecks }: { initialChecks: FitCheckView[] }) {
  const router = useRouter();
  const [checks, setChecks] = useState(initialChecks);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await fitCheckApi.delete(id);
      setChecks((current) => current.filter((check) => check.id !== id));
      setConfirmId(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message || "Couldn't delete this fit check.");
    }
    setBusyId(null);
  }

  if (!checks.length) {
    return <p className="rounded-2xl border border-dashed border-neutral-300 p-4 text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">No saved fit checks.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {checks.map((check) => (
        <article key={check.id} className="flex gap-3 rounded-2xl border border-neutral-200 p-3 dark:border-neutral-800">
          <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-neutral-100 dark:bg-neutral-900">
            {check.photoUrl && <Image src={check.photoUrl} alt="Saved fit-check selfie" fill unoptimized sizes="96px" className="object-cover" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{formatDate(check.createdAt)}</p>
            <p className="mt-1 font-semibold">{check.result.can_rate ? `${check.result.score}/10` : "Not rated"}</p>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">{check.result.verdict}</p>
            {confirmId === check.id ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs text-red-600 dark:text-red-400">Delete photo and result?</span>
                <button type="button" onClick={() => setConfirmId(null)} disabled={busyId === check.id} className="min-h-11 rounded-lg px-2 text-sm">Keep</button>
                <button type="button" onClick={() => void remove(check.id)} disabled={busyId === check.id} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-red-600 disabled:opacity-50 dark:text-red-400">
                  {busyId === check.id ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
                  Delete
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmId(check.id)} className="mt-1 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-red-600 dark:text-red-400">
                <Trash2 className="size-4" aria-hidden /> Delete
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
