import Link from "next/link";
import type { Metadata } from "next";
import { AdSlot } from "@/components/AdSlot";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { JsonLd } from "@/components/JsonLd";
import { MeetingCountdown } from "@/components/MeetingCountdown";
import { ProbabilityTable } from "@/components/ProbabilityTable";
import { ForecastWindow } from "@/components/ForecastWindow";
import { Rule } from "@/components/Rule";
import { SectionLabel } from "@/components/SectionLabel";
import { AD_SLOTS } from "@/lib/ad-slots";
import { forecastExpiresAt } from "@/lib/snapshots";
import { getFedProbabilities, getMeetingHistory } from "@/lib/data";
import { FED_CALENDAR_URL, FED_DECISION_ID, POLICY_REFERENCES, upcomingFedDecisions } from "@/lib/policy-rates";
import type { MeetingProbabilities, Outcome } from "@/lib/types";

export const revalidate = 0;

const BASE_URL = "https://rateradar-web.vercel.app";

function formatLongDate(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatShortDate(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function topOutcome(m: MeetingProbabilities): Outcome | null {
  return [...m.outcomes].sort((a, b) => b.probability - a.probability)[0] ?? null;
}

function summarize(next: MeetingProbabilities | null): string {
  const top = next && topOutcome(next);
  if (!top) return "No current market estimate is available for the next Fed decision.";
  const pct = Math.round(top.probability * 100);
  const action = top.label === "Hold" ? "hold rates" : `move ${top.label}`;
  return `The ${next.source_date} futures session implies a ${pct}% chance the Fed will ${action} at the ${formatShortDate(next.meeting.meeting_date)} meeting.`;
}

async function getSchedule() {
  const forecasts = await getFedProbabilities();
  const byDate = new Map(forecasts.map((m) => [m.meeting.meeting_date, m]));
  const dates = [...new Set([...upcomingFedDecisions(), ...byDate.keys()])].sort();
  const [nextDate] = dates;
  return { forecasts, dates, byDate, nextDate, next: byDate.get(nextDate) ?? null };
}

export async function generateMetadata(): Promise<Metadata> {
  const { next, nextDate } = await getSchedule();
  const title = nextDate
    ? `Next Fed rate decision · ${formatShortDate(nextDate)}`
    : "Fed rate decisions and FOMC schedule";
  const description = next
    ? `${summarize(next)} Explore the FOMC estimates and meeting dates.`
    : "Check the Federal Reserve calendar, the dated target range and available meeting estimates.";
  return {
    title,
    description,
    openGraph: { title, description, type: "website", images: ["/api/og/default"] },
    alternates: { canonical: "/fed" },
  };
}

export default async function FedHubPage() {
  const { forecasts, dates, byDate, nextDate, next } = await getSchedule();
  const history = next ? await getMeetingHistory(next.meeting.id) : [];

  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${BASE_URL}/` },
            { "@type": "ListItem", position: 2, name: "Fed", item: `${BASE_URL}/fed` },
          ],
        }}
      />

      <header className="mb-12">
        <SectionLabel>Federal Reserve (FOMC)</SectionLabel>
        <h1 className="mt-3 font-serif text-5xl font-medium leading-tight tracking-tight text-ink sm:text-6xl">
          {nextDate ? `Next FOMC decision · ${formatLongDate(nextDate)}` : "FOMC rate decisions"}
        </h1>
        <p className="mt-4 leading-relaxed text-ink-soft">
          The Fed set a target range of {POLICY_REFERENCES.FED.rate} in its{" "}
          <a className="text-hold underline underline-offset-4" href={POLICY_REFERENCES.FED.url}>
            {POLICY_REFERENCES.FED.date} decision
          </a>.{" "}
          <Link className="text-cut underline underline-offset-4" href={`/meeting/${FED_DECISION_ID}`}>
            December decision details
          </Link>{" · "}
          <a className="text-hold underline underline-offset-4" href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm">
            Official FOMC calendar
          </a>
        </p>
        {nextDate && (
          <div className="mt-4 text-ink-mute">
            <MeetingCountdown meetingDate={nextDate} />
          </div>
        )}
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <AppStoreBadge slug="fed-hero" priority />
          <span className="max-w-xs text-sm leading-relaxed text-ink-mute">
            Track the FOMC odds on your phone and get{" "}
            <Link
              href="/rate-cut-alerts"
              className="text-cut underline-offset-4 hover:text-ink hover:underline"
            >
              an alert when they move
            </Link>
            .
          </span>
        </div>
        <Link href="/2027-rate-decision-calendar" className="mt-5 inline-block font-medium text-hold underline underline-offset-4">
          Download the 2027 Fed and ECB calendar →
        </Link>
      </header>

      <Rule />

      <ForecastWindow
        expiresAt={next ? forecastExpiresAt(forecasts) : null}
        sourceDate={next?.source_date}
        capturedAt={next?.snapshot_at}
      >
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              {
                "@type": "Question",
                name: "When is the next Fed rate decision?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: nextDate
                    ? `The next FOMC decision is scheduled for ${formatLongDate(nextDate)}.`
                    : "Consult the Federal Reserve’s official meeting calendar for the next decision date.",
                },
              },
              {
                "@type": "Question",
                name: "Will the Fed cut rates at the next meeting?",
                acceptedAnswer: { "@type": "Answer", text: summarize(next) },
              },
            ],
          }}
        />
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">
          {summarize(next)}
        </p>
        {next && (
          <section className="my-12">
            <SectionLabel>Next meeting · outcome distribution</SectionLabel>
            <h2 className="mt-2 mb-6 font-serif text-3xl font-medium text-ink">
              Will the Fed cut rates on {formatShortDate(next.meeting.meeting_date)}?
            </h2>
            <ProbabilityTable data={next} history={history} showDetailLink={false} />
            <Link
              href={`/meeting/FED-${next.meeting.meeting_date}`}
              className="mt-4 inline-block text-sm text-cut hover:text-ink underline-offset-4 hover:underline"
            >
              Full history &amp; detail →
            </Link>
          </section>
        )}

        <Rule tone="soft" />

        {dates.length > 0 && (
          <section className="my-12">
            <SectionLabel>Upcoming FOMC decisions</SectionLabel>
            <p className="mt-3 text-ink-soft">
              The{" "}
              <a href={FED_CALENDAR_URL} className="text-hold underline underline-offset-4">
                revised 2027 schedule
              </a>{" "}
              lists seven tentative decision dates. The October meeting is reserved for strategy discussions.
            </p>
            <ul className="mt-4 divide-y divide-ink/10">
              {dates.map((date) => {
                const m = byDate.get(date);
                const t = m && topOutcome(m);
                return (
                  <li key={date}>
                    <Link
                      href={`/meeting/FED-${date}`}
                      className="flex items-center justify-between gap-4 py-3 text-ink hover:text-cut"
                    >
                      <time className="font-medium" dateTime={date}>{formatLongDate(date)}</time>
                      <span className="font-mono text-sm tabular-nums text-ink-mute">
                        {t ? `${t.label} · ${Math.round(t.probability * 100)}%` : "No estimate"}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </ForecastWindow>

      <section className="my-10" aria-label="Advertisement">
        <AdSlot slot={AD_SLOTS.fed} format="auto" />
      </section>

      <Rule />

      <footer className="mt-10 pt-8 text-sm text-ink-mute">
        <p>
          RateRadar schedules two checks each weekday. Quotes and calculations
          can be delayed. See{" "}
          <Link href="/methodology" className="text-cut hover:text-ink underline-offset-4 hover:underline">
            methodology
          </Link>
          . Not financial advice.
        </p>
      </footer>
    </main>
  );
}
