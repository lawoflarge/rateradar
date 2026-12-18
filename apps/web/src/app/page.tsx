import type { Metadata } from "next";
import Link from "next/link";
import { AdSlot } from "@/components/AdSlot";
import { AppScreenshot } from "@/components/AppScreenshot";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { ImpliedRateCurve } from "@/components/ImpliedRateCurve";
import { MeetingCountdown } from "@/components/MeetingCountdown";
import { MethodologyBadge } from "@/components/MethodologyBadge";
import { MostLikelyPath } from "@/components/MostLikelyPath";
import { ProbabilityTable } from "@/components/ProbabilityTable";
import { ForecastWindow } from "@/components/ForecastWindow";
import { Rule } from "@/components/Rule";
import { SectionLabel } from "@/components/SectionLabel";
import {
  getFedForecast,
  getMeetingHistory,
} from "@/lib/data";
import { forecastStartingRate, ECB_DECISION_TEXT, upcomingEcbDecisions, upcomingFedDecisions } from "@/lib/policy-rates";
import { forecastExpiresAt } from "@/lib/snapshots";
import type { MeetingProbabilities, ProbabilitySeries } from "@/lib/types";

const GEO_DEFINITION =
  "Track Fed and ECB decision dates on iPhone. Choose reminders and check how Fed estimates move when fresh futures prices are available.";

const SHOTS = [
  ["02", "Set a reminder"],
  ["03", "Compare policy rates"],
  ["04", "Check the Fed calendar"],
] as const;

const FAQ_ITEMS = [
  {
    q: "Where does RateRadar get its Fed estimates?",
    a: "RateRadar estimates the odds of Fed decisions from 30-Day Fed Funds Futures prices. The methodology page explains the model and its assumptions.",
  },
  {
    q: "When is the next FOMC meeting?",
    a: "The Federal Reserve schedules seven policy decisions in 2027. Its October meeting is reserved for strategy discussions. RateRadar lists decision dates and shows market estimates when available.",
  },
  {
    q: "Does RateRadar track the European Central Bank too?",
    a: `RateRadar includes the European Central Bank calendar and its deposit rate. ${ECB_DECISION_TEXT} RateRadar does not publish ECB probabilities.`,
  },
  {
    q: "What does market-implied probability mean?",
    a: "A market-implied probability is an estimate inferred from traded prices. It depends on how the model interprets those prices. The estimate can change before the committee meets.",
  },
  {
    q: "Can I see how expectations changed over time?",
    a: "Yes. Open a Fed meeting with saved observations to see how estimates moved between snapshots. The app displays up to 60 days of history.",
  },
  {
    q: "Is there a free app to track Fed rate decisions?",
    a: "Yes. The RateRadar iPhone app is free with ads. You can use it without an account, subscription or in-app purchase.",
  },
];

const faqPageLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export const metadata: Metadata = {
  title: "Fed rate cut odds, probability history and ECB meetings",
  description:
    "Follow Fed cut, hold and hike estimates when available. Read up to 60 days of probability history, compare changes and check ECB meeting dates.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "RateRadar · Fed odds and ECB meetings",
    description:
      "Follow a Fed decision over time and see how to compare two probability snapshots.",
    type: "website",
  },
};

// Recheck scheduled releases on each render. Source files still use the fetch cache.
export const revalidate = 0;

async function prefetchHistory(
  snapshots: MeetingProbabilities[],
  count: number,
): Promise<Record<string, ProbabilitySeries[]>> {
  const out: Record<string, ProbabilitySeries[]> = {};
  for (const s of snapshots.slice(0, count)) {
    out[s.meeting.id] = await getMeetingHistory(s.meeting.id, 60);
  }
  return out;
}

export default async function Home() {
  const { meetings: fed, version } = await getFedForecast();
  const [nextFed] = upcomingFedDecisions();
  const [nextEcb] = upcomingEcbDecisions();

  const fedHistory = await prefetchHistory(fed, 3);
  const next = fed[0];
  const nextTop = next
    ? [...next.outcomes].sort((a, b) => b.probability - a.probability)[0]
    : null;

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-6 sm:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPageLd) }}
      />
      <header className="mb-10 grid items-center gap-8 md:grid-cols-[1fr_255px] md:gap-12 lg:gap-20">
        <div>
          <SectionLabel>Federal Reserve · European Central Bank</SectionLabel>
          <h1 className="mt-4 font-serif text-[clamp(2.5rem,6vw,4.5rem)] font-medium leading-[1.03] tracking-tight">
            Rate decisions, <span className="italic text-hold">on your calendar.</span>
          </h1>
          <p data-geo-definition className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">
            {GEO_DEFINITION}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <AppStoreBadge slug="hero" priority />
            <span className="text-sm text-ink-mute">
              Free with ads. No account. iOS 17 or later.
            </span>
          </div>
          <p className="mt-6 max-w-xl border-l-2 border-cut pl-4 leading-relaxed">
            Prefer your own calendar?{" "}
            <Link href="/2027-rate-decision-calendar" className="text-hold underline underline-offset-4">
              Download the 15 decision dates for 2027
            </Link>
          </p>
        </div>
        <figure className="mx-auto w-[min(63vw,240px)]">
          <div className="relative isolate">
            <div aria-hidden="true" className="absolute inset-0 -z-10 -rotate-6 rounded-lg bg-cut-soft" />
            <AppScreenshot id="01" sizes="(max-width: 380px) 63vw, 240px" priority />
          </div>
          <figcaption className="mt-5 text-center text-sm text-ink-mute">
            Version 1.4 preview · Tap to enlarge
          </figcaption>
        </figure>
      </header>

      <Rule />

      <section className="my-12" aria-labelledby="app-heading">
        <SectionLabel>Inside the iPhone app</SectionLabel>
        <h2
          id="app-heading"
          className="mt-2 font-serif text-3xl font-medium leading-tight tracking-tight text-ink"
        >
          Plan for the next announcement
        </h2>
        <p className="mt-3 max-w-2xl leading-relaxed text-ink-soft">
          Preview the English screens in version 1.4, captured on December 18, 2026. Tap to enlarge.
        </p>
        <ul className="mt-8 flex snap-x gap-5 overflow-x-auto px-2 pb-5 pt-2 md:justify-center md:gap-8">
          {SHOTS.map(([id, caption]) => (
            <li key={id} className="w-[min(65vw,230px)] shrink-0 snap-start md:w-[29%] md:max-w-[250px]">
              <AppScreenshot id={id} sizes="(max-width: 354px) 65vw, 250px" />
              <p className="mt-4 font-serif text-lg">{caption}</p>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <AppStoreBadge slug="screenshots" />
          <p className="max-w-md text-sm leading-relaxed text-ink-mute">
            Explore{" "}
            <Link
              href="/fed-rate-tracker-app"
              className="text-cut underline-offset-4 hover:text-ink hover:underline"
            >
              what it does
            </Link>
            ,{" "}
            <Link
              href="/rate-cut-alerts"
              className="text-cut underline-offset-4 hover:text-ink hover:underline"
            >
              how the alerts work
            </Link>
            , and{" "}
            <Link
              href="/cme-fedwatch-alternative"
              className="text-cut underline-offset-4 hover:text-ink hover:underline"
            >
              how it compares to CME FedWatch
            </Link>
            .
          </p>
        </div>
      </section>

      <Rule />

      <ForecastWindow
        expiresAt={next ? forecastExpiresAt(fed) : null}
        sourceDate={next?.source_date}
      >
        {next && nextTop && (
          <section className="my-12">
            <SectionLabel>Fed · next available estimate</SectionLabel>
            <div className="mt-4 grid gap-8 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <div className="text-sm uppercase tracking-wider text-cut">
                  Federal Reserve{" "}
                  ·{" "}
                  {new Date(next.meeting.meeting_date + "T00:00:00").toLocaleDateString(
                    "en-US",
                    { dateStyle: "long" },
                  )}
                </div>
                <h2 className="mt-2 font-serif text-3xl font-medium leading-tight">
                  {nextTop.label === "Hold" ? "Hold rates" : `Move ${nextTop.label}`}
                </h2>
                <p className="mt-2 text-ink-soft">
                  Estimated probability of this outcome{" "}
                  <span className="font-mono tabular-nums font-semibold text-ink">
                    {(nextTop.probability * 100).toFixed(0)}%
                  </span>.
                </p>
              </div>
              <div className="space-y-2">
                <MeetingCountdown meetingDate={next.meeting.meeting_date} />
                <MethodologyBadge version={version} snapshotAt={next.snapshot_at} />
              </div>
            </div>
          </section>
        )}

        <section className="my-10 border-y border-rule-soft py-7">
          {!next && (
            <p className="mb-3">
              {nextFed && (
                <Link href="/fed" className="text-hold underline underline-offset-4">
                  Next scheduled Fed decision · {new Date(nextFed + "T00:00:00").toLocaleDateString("en-US", { dateStyle: "long" })}
                </Link>
              )}{" "}
              No upcoming Fed estimates are available. Check the{" "}
              <a className="underline underline-offset-4" href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm">
                official FOMC calendar
              </a>{" "}
              for decision dates.
            </p>
          )}
          <p>
            <Link href="/ecb" className="text-hold underline underline-offset-4">ECB meeting calendar</Link>
            {nextEcb && ` · Next decision scheduled for ${new Date(nextEcb + "T00:00:00").toLocaleDateString("en-US", { dateStyle: "long" })}`}
            {" "}· Forward odds are unavailable for the euro area.
          </p>
        </section>

        <section className="my-10" aria-label="Sponsored">
          <AdSlot slot="4397253039" format="auto" />
        </section>

        {fed.length > 0 && (
          <section className="my-12">
            <SectionLabel>Fed rate path and implied curve</SectionLabel>
            <div className="mt-4 grid gap-8 lg:grid-cols-2">
              <MostLikelyPath snapshots={fed} label="Fed path" />
              <ImpliedRateCurve
                snapshots={fed}
                startingRate={forecastStartingRate(fed[0])}
                bankLabel="Federal Reserve"
              />
            </div>
          </section>
        )}

        {fed.length > 0 && (
          <>
            <Rule tone="soft" />
            <section className="my-12">
              <SectionLabel>Per-meeting probabilities · Fed</SectionLabel>
              <div className="mt-6 space-y-12">
                {fed.slice(0, 3).map((s) => (
                  <ProbabilityTable
                    key={s.meeting.id}
                    data={s}
                    history={fedHistory[s.meeting.id]}
                  />
                ))}
              </div>
            </section>
          </>
        )}
      </ForecastWindow>

      <Rule tone="soft" />

      <section className="my-12 max-w-2xl" aria-labelledby="change-heading">
        <SectionLabel>Free calculator</SectionLabel>
        <h2 id="change-heading" className="mt-3 font-serif text-3xl font-medium tracking-tight">
          How much did the odds move?
        </h2>
        <p className="mt-4 leading-relaxed text-ink-soft">
          A move from 40% to 48% is eight percentage points, a relative increase of 20%.
          RateRadar uses the point difference for its Fed shift alerts.
        </p>
        <Link href="/percentage-point-calculator" className="mt-4 inline-block text-hold underline underline-offset-4">
          Compare two percentages
        </Link>
      </section>

      <Rule tone="soft" />

      <section className="my-12" aria-labelledby="faq-heading">
        <SectionLabel>FAQ</SectionLabel>
        <h2
          id="faq-heading"
          className="mt-4 font-serif text-3xl font-medium leading-tight tracking-tight text-ink"
        >
          Frequently asked questions
        </h2>
        <dl className="mt-8 space-y-8">
          {FAQ_ITEMS.map((f) => (
            <div key={f.q}>
              <dt className="font-serif text-xl font-medium text-ink">{f.q}</dt>
              <dd className="mt-2 max-w-2xl leading-relaxed text-ink-soft">
                {f.a}
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
          <AppStoreBadge slug="faq" />
          <span className="text-sm text-ink-mute">
            Get decision reminders on your iPhone.
          </span>
        </div>
      </section>

      <Rule />

      <footer className="mt-12 pt-8 text-sm text-ink-mute">
        <p>
          RateRadar estimates Fed probabilities from futures prices. ECB coverage uses published rates.
          This page is for information only.
        </p>
        <p className="mt-3 text-xs">
          Built by{" "}
          <a
            href="https://github.com/lawoflarge"
            className="text-cut hover:text-ink underline-offset-4 hover:underline"
          >
            lawoflarge
          </a>
        </p>
      </footer>
    </main>
  );
}
