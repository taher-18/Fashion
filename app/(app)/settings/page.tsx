import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { ChevronLeft } from "lucide-react";
import LogoutButton from "@/components/LogoutButton";
import AccountDeletionPanel from "@/components/settings/AccountDeletionPanel";
import AccountDetailsEditor from "@/components/settings/AccountDetailsEditor";
import AiSwitch from "@/components/settings/AiSwitch";
import BackupPanel from "@/components/settings/BackupPanel";
import FitChecksManager from "@/components/settings/FitChecksManager";
import OccasionsEditor from "@/components/settings/OccasionsEditor";
import PreferencesEditor from "@/components/settings/PreferencesEditor";
import { AI_COOKIE, aiConfigured, aiLabel } from "@/lib/ai/client";
import { dbConfigured } from "@/lib/db/client";
import { listFitChecks } from "@/lib/db/fitChecks";
import { listItems } from "@/lib/db/items";
import { listOccasions } from "@/lib/db/occasions";
import { getAccountEmail, getProfile } from "@/lib/db/profiles";
import { signPhotoUrls } from "@/lib/db/storage";
import { getCurrentUserId } from "@/lib/session";

export default async function SettingsPage() {
  await connection();
  const configured = aiConfigured();
  const switchedOff = (await cookies()).get(AI_COOKIE)?.value === "off";
  const userId = await getCurrentUserId();
  if (!userId) redirect("/login");
  const [profile, occasions, items, fitChecks, email] = await Promise.all([
    getProfile(userId),
    dbConfigured() ? listOccasions(userId) : Promise.resolve([]),
    dbConfigured() ? listItems(userId) : Promise.resolve([]),
    dbConfigured() ? listFitChecks(userId) : Promise.resolve([]),
    getAccountEmail(userId),
  ]);
  if (!profile) redirect("/login");
  const photoUrls = await signPhotoUrls(userId, fitChecks.map((check) => check.photo_path));
  const fitCheckViews = fitChecks.map((check) => ({
    id: check.id,
    photoUrl: photoUrls[check.photo_path] ?? null,
    result: check.ai_result,
    createdAt: check.created_at,
  }));

  return (
    <main className="px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <Link href="/" className="-ml-2 inline-flex h-11 items-center gap-1 px-2 text-sm font-medium text-neutral-500 dark:text-neutral-400">
        <ChevronLeft className="size-5" aria-hidden /> Today
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold text-neutral-500 dark:text-neutral-400">Account</h2>
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-neutral-200 p-4 dark:border-neutral-800">
          <p className="font-medium">{profile.display_name}</p>
          <LogoutButton />
        </div>
        <div className="mt-3">
          <AccountDetailsEditor displayName={profile.display_name} email={email} />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-semibold text-neutral-500 dark:text-neutral-400">Delete account</h2>
        <AccountDeletionPanel requestedAt={profile.deletion_requested_at} />
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold text-neutral-500 dark:text-neutral-400">AI</h2>
        <AiSwitch
          configured={configured.enabled}
          reason={configured.enabled ? null : configured.reason}
          model={aiLabel()}
          on={!switchedOff}
        />
      </section>

      <section className="mt-8">
        <h2 className="mb-1 text-sm font-semibold text-neutral-500 dark:text-neutral-400">Style preferences</h2>
        <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">Favorites help rank outfits. Avoided items and types won&apos;t be picked. Your usual occasion and weather start Today.</p>
        <PreferencesEditor profile={profile} occasions={occasions} items={items} />
      </section>

      <section className="mt-8">
        <h2 className="mb-1 text-sm font-semibold text-neutral-500 dark:text-neutral-400">Photo privacy</h2>
        <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">
          When you tap Auto-tag or Rate my fit, that photo is sent to {aiLabel() ?? "the configured AI provider"} for analysis.
          Auto-tag photos aren&apos;t saved by the AI request. Rate my fit selfies and results are saved to your account until you delete them.
          Choose for me sends item details, the occasion/weather, your preferences and your outfit ratings to AI, but no photos. Regular outfit picks don&apos;t send data to AI.
        </p>
        <FitChecksManager initialChecks={fitCheckViews} />
      </section>

      <section className="mt-8">
        <h2 className="mb-1 text-sm font-semibold text-neutral-500 dark:text-neutral-400">Occasions</h2>
        <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">The chips on Today and Rate. Formality runs from 1 (lounge) to 5 (formal).</p>
        <OccasionsEditor occasions={occasions} />
      </section>

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-semibold text-neutral-500 dark:text-neutral-400">Backup</h2>
        <BackupPanel />
      </section>
    </main>
  );
}
