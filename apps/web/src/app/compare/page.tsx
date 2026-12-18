import type { Metadata } from "next";
import Link from "next/link";
import { AdSlot } from "@/components/AdSlot";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { ImpliedRateCurve } from "@/components/ImpliedRateCurve";
import { MostLikelyPath } from "@/components/MostLikelyPath";
import { ForecastWindow } from "@/components/ForecastWindow";
import { Rule } from "@/components/Rule";
import { SectionLabel } from "@/components/SectionLabel";
import { AD_SLOTS } from "@/lib/ad-slots";
import { forecastExpiresAt } from "@/lib/snapshots";
import { getFedProbabilities } from "@/lib/data";
import {
  ECB_DEPOSIT_CHANGE,
  forecastStartingRate,
  POLICY_REFERENCES,
  upcomingEcbDecisions,
  upcomingFedDecisions,
} from "@/lib/policy-rates";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Fed vs ECB · reference rates and meeting dates",
  description:
    "Compare dated policy rates and upcoming Federal Reserve and ECB meetings, with Fed pricing estimates when available.",
  openGraph: {
    title: "Fed vs ECB · reference rates and meeting dates",
    description:
      "Compare dated policy rates and upcoming Federal Reserve and ECB meetings, with Fed pricing estimates when available.",
    type: "website",
  },
  alternates: { canonical: "/compare" },
};

export default async function ComparePage() {
  const fed = await getFedProbabilities();
  const [nextEcb] = upcomingEcbDecisions();

  const banks = [
    { id: "FED", href: "/fed", meeting: upcomingFedDecisions()[0] ?? fed[0]?.meeting.meeting_date },
    { id: "ECB", href: "/ecb", meeting: nextEcb },
  ] as const;

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <header className="mb-12">
        <SectionLabel>Policy reference rates</SectionLabel>
        <h1 className="mt-4 font-serif text-5xl font-medium tracking-tight text-ink sm:text-6xl">
          Fed vs ECB
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">
          The Fed sets a target range. The ECB publishes a deposit rate.
          Compare their dated decisions below. Fed estimates depend on available
          futures prices. There is no forward pricing feed for the ECB.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <AppStoreBadge slug="compare-hero" priority />
          <span className="max-w-xs text-sm leading-relaxed text-ink-mute">
            Both central banks in one{" "}
            <Link
              href="/fed-rate-tracker-app"
              className="text-cut underline-offset-4 hover:text-ink hover:underline"
            >
              free iPhone app
            </Link>
            .
          </span>
        </div>
        <Link href="/2027-rate-decision-calendar" className="mt-5 inline-block font-medium text-hold underline underline-offset-4">
          Download the 2027 Fed and ECB calendar →
        </Link>
      </header>

      <Rule />

      <section aria-label="Dated policy decisions" className="my-10 grid gap-8 sm:grid-cols-2">
        {banks.map(({ id, href, meeting }) => {
          const ref = POLICY_REFERENCES[id];
          return (
            <div key={id}>
              <SectionLabel>{ref.label} · {ref.date}</SectionLabel>
              <h2 className="mt-2 font-serif text-3xl font-medium">
                {id === "ECB" ? ECB_DEPOSIT_CHANGE : ref.rate}
              </h2>
              {"effectiveDate" in ref && (
                <p className="mt-2 text-ink-soft">
                  Effective <time dateTime={ref.effectiveISO}>{ref.effectiveDate}</time>
                </p>
              )}
              <a className="mt-3 block text-hold underline underline-offset-4" href={ref.url}>
                {id === "ECB" ? "ECB" : "FOMC"} decision statement
              </a>
              <Link href={href} className="mt-6 block underline underline-offset-4">
                {id === "FED" ? "Fed" : "ECB"} meeting calendar
              </Link>
              {meeting && (
                <Link href={`/meeting/${id}-${meeting}`} className="mt-2 inline-block text-hold underline underline-offset-4">
                  Scheduled decision · <time dateTime={meeting}>{meeting}</time>
                </Link>
              )}
            </div>
          );
        })}
      </section>

      {fed.length > 0 && (
        <ForecastWindow
          expiresAt={forecastExpiresAt(fed)}
          sourceDate={fed[0].source_date}
          capturedAt={fed[0].snapshot_at}
        >
          <Rule tone="soft" />
          <section className="my-12 space-y-8">
            <h2 className="font-serif text-2xl font-medium">Fed estimates by meeting</h2>
            <MostLikelyPath snapshots={fed} label="Fed most-likely path" />
            <ImpliedRateCurve
              snapshots={fed}
              startingRate={forecastStartingRate(fed[0])}
              bankLabel="Federal Reserve"
            />
          </section>
        </ForecastWindow>
      )}

      <section className="my-10" aria-label="Advertisement">
        <AdSlot slot={AD_SLOTS.compare} format="auto" />
      </section>

      <Rule />

      <footer className="mt-10 pt-8 text-sm text-ink-mute">
        <p>
          The reference decisions may have different dates. For data sources and limits, see the{" "}
          <a
            href="/methodology"
            className="text-cut hover:text-ink underline-offset-4 hover:underline"
          >
            methodology
          </a>
          .
        </p>
      </footer>
    </main>
  );
}
