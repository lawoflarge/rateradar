import type { Metadata } from "next";

import Link from "next/link";

import { AdSlot } from "@/components/AdSlot";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { ScenarioBuilder } from "@/components/ScenarioBuilder";
import { ForecastWindow } from "@/components/ForecastWindow";
import { Rule } from "@/components/Rule";
import { SectionLabel } from "@/components/SectionLabel";
import { AD_SLOTS } from "@/lib/ad-slots";
import { forecastExpiresAt } from "@/lib/snapshots";
import { getFedProbabilities } from "@/lib/data";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Rate scenarios · what-if conditional paths",
  description:
    "Try a hypothetical Fed meeting outcome when estimates are available, or compare two probabilities in percentage points.",
  openGraph: {
    title: "Rate scenarios · what-if conditional paths",
    description:
      "What if the Fed cuts at its next meeting? Explore a hypothetical rate path or compare two probabilities.",
    type: "website",
  },
  alternates: { canonical: "/scenarios" },
};

export default async function ScenariosPage() {
  const fed = await getFedProbabilities();
  // A conditional path needs a real anchor and a later meeting to project.
  const hasPath = fed.length > 1 && fed.every(({ outcomes }) =>
    outcomes.some((outcome) => outcome.post_meeting_rate !== 0) &&
    outcomes.every((outcome) => Number.isFinite(outcome.post_meeting_rate)),
  );

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <SectionLabel>Scenarios</SectionLabel>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
        Conditional rate paths
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-mute">
        A Fed scenario shows how one hypothetical decision would change the
        starting point for later meetings. ECB scenarios need forward prices,
        which are currently unavailable.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <AppStoreBadge slug="scenarios-hero" priority />
        <span className="max-w-xs text-sm leading-relaxed text-ink-mute">
          Scenarios are in the{" "}
          <Link
            href="/fed-rate-tracker-app"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            iPhone app
          </Link>{" "}
          as well.
        </span>
      </div>
      <Rule />
      <div className="mt-6">
        {hasPath ? (
          <ForecastWindow
            expiresAt={forecastExpiresAt(fed)}
            sourceDate={fed[0].source_date}
            capturedAt={fed[0].snapshot_at}
          >
            <ScenarioBuilder fed={fed} />
          </ForecastWindow>
        ) : (
          <p>There is no complete Fed rate path available right now.{" "}
            <Link className="underline underline-offset-4" href="/percentage-point-calculator">Try a sample probability comparison.</Link>
          </p>
        )}
      </div>
      <section className="my-10" aria-label="Advertisement">
        <AdSlot slot={AD_SLOTS.scenarios} format="auto" />
      </section>
    </main>
  );
}
