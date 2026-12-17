import Link from "next/link";
import type { Metadata } from "next";
import { AdSlot } from "@/components/AdSlot";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { JsonLd } from "@/components/JsonLd";
import { MeetingCountdown } from "@/components/MeetingCountdown";
import { Rule } from "@/components/Rule";
import { SectionLabel } from "@/components/SectionLabel";
import { AD_SLOTS } from "@/lib/ad-slots";
import { getEcbProbabilities, pickNextMeeting } from "@/lib/data";
import { POLICY_REFERENCES } from "@/lib/policy-rates";

const source = POLICY_REFERENCES.ECB;

export const revalidate = 300;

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

export async function generateMetadata(): Promise<Metadata> {
  const next = pickNextMeeting(await getEcbProbabilities());
  const title = next
    ? `Next ECB Meeting ${formatShortDate(next.meeting.meeting_date)}: rate decision`
    : "Next ECB Meeting: Governing Council schedule";
  const description = next
    ? `The next ECB Governing Council rate decision is on ${formatLongDate(next.meeting.meeting_date)}. See the schedule and dated deposit rate reference.`
    : "Check ECB decision dates and the source for RateRadar’s reference deposit rate.";
  return {
    title,
    description,
    openGraph: { title, description, type: "website", images: ["/api/og/default"] },
    alternates: { canonical: "/ecb" },
  };
}

export default async function EcbHubPage() {
  const meetings = await getEcbProbabilities();
  const next = pickNextMeeting(meetings);
  const todayISO = new Date().toISOString().slice(0, 10);
  const upcoming = [...meetings]
    .filter((m) => m.meeting.meeting_date >= todayISO)
    .sort((a, b) => (a.meeting.meeting_date < b.meeting.meeting_date ? -1 : 1));
  const year = next
    ? new Date(next.meeting.meeting_date).getFullYear()
    : new Date().getFullYear();

  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "When is the next ECB meeting?",
              acceptedAnswer: {
                "@type": "Answer",
                text: next
                  ? `The next ECB Governing Council monetary-policy meeting is on ${formatLongDate(next.meeting.meeting_date)}.`
                  : "The next ECB meeting date will be shown here once scheduled.",
              },
            },
            {
              "@type": "Question",
              name: "What ECB rate does RateRadar use?",
              acceptedAnswer: {
                "@type": "Answer",
                text: `The ECB deposit facility rate was ${source.rate} in its ${source.date} decision.`,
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
          {next ? `Next ECB Meeting: ${formatLongDate(next.meeting.meeting_date)}` : "Next ECB Meeting"}
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">
          The ECB Governing Council sets the deposit facility rate.
          {next ? ` The next decision is on ${formatLongDate(next.meeting.meeting_date)}.` : ""}
        </p>
        {next && (
          <div className="mt-4 text-ink-mute">
            <MeetingCountdown meetingDate={next.meeting.meeting_date} />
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
      </header>

      <Rule />

      <section className="my-10 grid gap-8 border-y border-ink/15 py-8 sm:grid-cols-2">
        <div>
          <SectionLabel>Reference deposit rate</SectionLabel>
          <div className="mt-2 font-serif text-2xl font-medium text-ink">{source.rate}</div>
          <a href={source.url} className="mt-1 block text-sm text-hold underline underline-offset-4">
            ECB decision on {source.date}
          </a>
          <a className="mt-3 block text-sm text-hold underline underline-offset-4" href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html">
            Check the latest official ECB rates
          </a>
        </div>
        <div className="sm:border-l sm:border-ink/15 sm:pl-8">
          <SectionLabel>Forward odds</SectionLabel>
          <div className="mt-2 text-ink-soft">
            RateRadar uses a published deposit rate as its reference and has no market-implied ECB probabilities.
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
        <SectionLabel>{upcoming.length > 0 ? `Upcoming ${year} ECB meetings` : "ECB meetings"}</SectionLabel>
        <a className="mt-3 inline-block text-hold underline underline-offset-4" href="https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html">
          Official Governing Council calendar
        </a>
        <ul className="mt-4 divide-y divide-ink/10">
          {upcoming.map((m) => (
            <li key={m.meeting.id}>
              <Link
                href={`/meeting/${m.meeting.id}`}
                className="flex items-center justify-between py-3 text-ink hover:text-cut"
              >
                <span className="font-medium">{formatLongDate(m.meeting.meeting_date)}</span>
                <span className="font-mono text-sm tabular-nums text-ink-mute">View →</span>
              </Link>
            </li>
          ))}
        </ul>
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
