import Link from "next/link";
import type { Metadata } from "next";
import { AdSlot } from "@/components/AdSlot";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { JsonLd } from "@/components/JsonLd";
import { MeetingCountdown } from "@/components/MeetingCountdown";
import { Rule } from "@/components/Rule";
import { SectionLabel } from "@/components/SectionLabel";
import { AD_SLOTS } from "@/lib/ad-slots";
import {
  ECB_CALENDAR_URL,
  ECB_DECISION_ID,
  ECB_DECISION_TEXT,
  ECB_DEPOSIT_CHANGE,
  POLICY_REFERENCES,
  upcomingEcbDecisions,
} from "@/lib/policy-rates";

const source = POLICY_REFERENCES.ECB;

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

export function generateMetadata(): Metadata {
  const [next] = upcomingEcbDecisions();
  const title = next
    ? `Next ECB rate decision · ${formatShortDate(next)}`
    : "ECB rate decisions and Governing Council schedule";
  const description = next
    ? `The next ECB decision is scheduled for ${formatShortDate(next)}. The ${source.date} decision raised the deposit rate to ${source.rate} effective ${source.effectiveDate}.`
    : ECB_DECISION_TEXT;
  return {
    title,
    description,
    openGraph: { title, description, type: "website", images: ["/api/og/default"] },
    alternates: { canonical: "/ecb" },
  };
}

export default function EcbHubPage() {
  const upcoming = upcomingEcbDecisions();
  const [next] = upcoming;
  const nextAnswer = next
    ? `The next ECB Governing Council rate decision is scheduled for ${formatLongDate(next)}.`
    : "Check the official Governing Council calendar for the next rate decision.";

  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "When is the next ECB rate decision?",
              acceptedAnswer: {
                "@type": "Answer",
                text: nextAnswer,
              },
            },
            {
              "@type": "Question",
              name: `What did the ECB decide on ${source.date}?`,
              acceptedAnswer: {
                "@type": "Answer",
                text: ECB_DECISION_TEXT,
              },
            },
          ],
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${BASE_URL}/` },
            { "@type": "ListItem", position: 2, name: "ECB", item: `${BASE_URL}/ecb` },
          ],
        }}
      />

      <header className="mb-12">
        <SectionLabel>European Central Bank (Governing Council)</SectionLabel>
        <h1 className="mt-3 font-serif text-5xl font-medium leading-tight tracking-tight text-ink sm:text-6xl">
          {next ? `Next ECB rate decision · ${formatLongDate(next)}` : "ECB rate decisions"}
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">
          {nextAnswer}
        </p>
        {next && (
          <div className="mt-4 text-ink-mute">
            <MeetingCountdown bank="ECB" meetingDate={next} />
          </div>
        )}
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <AppStoreBadge slug="ecb-hero" priority />
          <span className="max-w-xs text-sm leading-relaxed text-ink-mute">
            The{" "}
            <Link
              href="/fed-rate-tracker-app"
              className="text-cut underline-offset-4 hover:text-ink hover:underline"
            >
              iPhone app
            </Link>{" "}
            carries the ECB calendar next to the Fed one.
          </span>
        </div>
        <Link href="/2027-rate-decision-calendar" className="mt-5 inline-block font-medium text-hold underline underline-offset-4">
          Download the 2027 Fed and ECB calendar →
        </Link>
      </header>

      <Rule />

      <section className="my-10 grid gap-8 border-y border-ink/15 py-8 sm:grid-cols-2">
        <div>
          <SectionLabel>Deposit rate change · {source.date}</SectionLabel>
          <div className="mt-2 font-serif text-2xl font-medium text-ink">
            {ECB_DEPOSIT_CHANGE}
          </div>
          <p className="mt-1 text-ink-soft">
            Effective <time dateTime={source.effectiveISO}>{source.effectiveDate}</time>
          </p>
          <p className="mt-3 text-ink-soft">
            The Governing Council announced this {source.changeBps}-basis-point increase on {source.date}.
          </p>
          <Link className="mt-3 inline-block text-cut underline underline-offset-4" href={`/meeting/${ECB_DECISION_ID}`}>
            December decision details
          </Link>
          <a href={source.url} className="mt-1 block text-sm text-hold underline underline-offset-4">
            Official ECB decision on {source.date}
          </a>
          <a className="mt-3 block text-sm text-hold underline underline-offset-4" href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html">
            Check the latest official ECB rates
          </a>
        </div>
        <div className="sm:border-l sm:border-ink/15 sm:pl-8">
          <SectionLabel>Forward odds</SectionLabel>
          <div className="mt-2 text-ink-soft">
            This is a dated ECB decision. RateRadar does not publish market-implied ECB probabilities.
          </div>
          <Link
            href="/methodology"
            className="mt-2 inline-block text-sm text-cut hover:text-ink underline-offset-4 hover:underline"
          >
            How we calculate →
          </Link>
        </div>
      </section>

      <Rule tone="soft" />

      <section className="my-12">
        <SectionLabel>ECB rate decision calendar</SectionLabel>
        <p className="mt-3 text-ink-soft">
          Decisions are scheduled for the second day of each monetary policy meeting.
        </p>
        <a className="mt-3 inline-block text-hold underline underline-offset-4" href={ECB_CALENDAR_URL}>
          Official Governing Council calendar
        </a>
        <div className="mt-6 grid gap-8 sm:grid-cols-2">
          {[...new Set(upcoming.map((date) => date.slice(0, 4)))].map((year) => (
            <section key={year}>
              <h2 className="font-serif text-2xl">{year}</h2>
              <ul className="mt-2 divide-y divide-ink/10">
                {upcoming.filter((date) => date.startsWith(year)).map((date) => (
                  <li key={date}>
                    <Link
                      href={`/meeting/ECB-${date}`}
                      className="flex items-center justify-between gap-3 py-3 hover:text-cut"
                    >
                      <time dateTime={date}>{formatLongDate(date)}</time>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>

      <section className="my-10" aria-label="Advertisement">
        <AdSlot slot={AD_SLOTS.ecb} format="auto" />
      </section>

      <Rule />

      <footer className="mt-10 pt-8 text-sm text-ink-mute">
        <p>
          ECB tracking uses the published deposit facility rate. See{" "}
          <Link href="/methodology" className="text-cut hover:text-ink underline-offset-4 hover:underline">
            methodology
          </Link>
          . Not financial advice.
        </p>
      </footer>
    </main>
  );
}
