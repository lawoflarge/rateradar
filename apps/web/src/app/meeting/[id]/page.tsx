import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdSlot } from "@/components/AdSlot";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { JsonLd } from "@/components/JsonLd";
import { MeetingContext } from "@/components/MeetingContext";
import { MeetingCountdown } from "@/components/MeetingCountdown";
import { ProbabilityTable } from "@/components/ProbabilityTable";
import { ForecastWindow } from "@/components/ForecastWindow";
import { Rule } from "@/components/Rule";
import { SectionLabel } from "@/components/SectionLabel";
import { ShareButtons } from "@/components/ShareButtons";
import { AD_SLOTS } from "@/lib/ad-slots";
import { forecastExpiresAt } from "@/lib/snapshots";
import { getFedProbabilities, getMeetingById, getMeetingContext, getMeetingHistory } from "@/lib/data";
import {
  berlinDate,
  berlinDecisionTime,
  decisionTimeMs,
  ecbMeetingCopy,
  isEcbDecision,
  POLICY_REFERENCES,
  upcomingFedDecisions,
} from "@/lib/policy-rates";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const revalidate = 0;

function formatLongDate(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatShortDate(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function fedCalendar(iso: string) {
  const decision = POLICY_REFERENCES.FED;
  if (iso === decision.decisionISO) {
    return {
      title: `Fed sets target range at ${decision.rate} · ${formatShortDate(iso)}`,
      question: `What did the Fed decide on ${decision.date}?`,
      answer: `On ${decision.date}, the FOMC set the federal funds target range at ${decision.rate}. The midpoint of that range is ${decision.midpoint}%.`,
      source: decision.url,
      sourceLabel: "Read the FOMC statement",
      completed: true,
    };
  }
  const date = formatShortDate(iso);
  const completed = decisionTimeMs("FED", iso) <= Date.now();
  return {
    title: `Federal Reserve rate decision · ${date}`,
    question: completed ? "When was this FOMC decision scheduled?" : "When is this FOMC decision?",
    answer: completed
      ? `The scheduled release time for ${date} has passed. Check the Federal Reserve’s archive for the decision.`
      : `The FOMC has a decision scheduled for ${date} at ${berlinDecisionTime("FED", iso)}. A current market estimate is unavailable.`,
    source: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
    sourceLabel: "Official FOMC calendar and statements",
    completed,
  };
}

async function getPageMeeting(id: string) {
  const date = id.slice(4);
  if (id.startsWith("ECB-") && isEcbDecision(date)) {
    return { bank: "ECB" as const, iso: date, calendar: ecbMeetingCopy(date, formatShortDate(date)) };
  }
  const data = await getMeetingById(id);
  if (data) {
    const top = [...data.outcomes].sort((a, b) => b.probability - a.probability)[0];
    return { bank: "FED" as const, iso: data.meeting.meeting_date, data, top };
  }
  // Dated links from the calendar and iPhone stay useful after an estimate expires.
  if (id.startsWith("FED-") && upcomingFedDecisions(date).includes(date)) {
    return { bank: "FED" as const, iso: date, calendar: fedCalendar(date) };
  }
  return null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const meeting = await getPageMeeting(id);
  if (!meeting) return { title: "Meeting not found" };
  const { bank, iso, top, calendar, data } = meeting;
  const date = formatShortDate(iso);
  const title = calendar?.title ?? `Will the Fed cut rates on ${date}?`;
  const description = calendar
    ? calendar.answer
    : `FOMC estimates for ${date} use the ${data.source_date} futures session. The model puts the chance to ${top.label === "Hold" ? "hold" : `move ${top.label}`} at ${Math.round(top.probability * 100)}%.`;
  const canonical = `/meeting/${bank}-${iso}`;
  const images = [data ? `/api/og${canonical}` : "/api/og/default"];
  const archiveWithoutResult = calendar?.completed && iso !== POLICY_REFERENCES[bank].decisionISO;
  return {
    title,
    description,
    openGraph: { title, description, url: canonical, type: "article", images },
    twitter: { card: "summary_large_image", title, description, images },
    alternates: { canonical },
    ...(archiveWithoutResult && { robots: { index: false, follow: true } }),
  };
}

export default async function MeetingPage({ params }: PageProps) {
  const { id } = await params;
  const meeting = await getPageMeeting(id);
  if (!meeting) notFound();
  const { bank, iso, calendar, data, top } = meeting;
  const resolvedId = data?.meeting.id ?? id;
  const [history, context, fed] = await Promise.all([
    data ? getMeetingHistory(resolvedId, 60) : [],
    data ? getMeetingContext(resolvedId) : { prior: null, next: null },
    data ? getFedProbabilities() : [],
  ]);
  const shortDate = formatShortDate(iso);
  const question = calendar?.question ?? `Will the Fed cut rates on ${shortDate}?`;
  const answer = calendar
    ? calendar.answer
    : `The ${data.source_date} futures session implies a ${Math.round(top.probability * 100)}% chance the Fed will ${top.label === "Hold" ? "hold rates" : `move ${top.label}`} at the ${shortDate} FOMC meeting.`;

  // Find a dated baseline. A month of observations can have multiple runs per day.
  const topSeries = top && history.find((s) => s.delta_bps === top.delta_bps);
  const cutoff = data ? Date.parse(data.snapshot_at) - 30 * 86400000 : 0;
  const then = topSeries?.series.findLast((point) => Date.parse(point.snapshot_at) <= cutoff);
  const delta = then && top && top.probability - then.probability;
  const deltaLabel = then && delta && Math.abs(delta) > 0.01
    ? `${delta > 0 ? "+" : ""}${(delta * 100).toFixed(0)} percentage points since ${berlinDate(new Date(then.snapshot_at))}`
    : null;

  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: calendar?.title ?? `${bank} ${shortDate} rate decision`,
          description: answer,
          ...(calendar && { citation: calendar.source }),
          author: { "@type": "Organization", name: "RateRadar" },
          publisher: { "@type": "Organization", name: "RateRadar" },
          mainEntityOfPage: `https://rateradar-web.vercel.app/meeting/${bank}-${iso}`,
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Home",
              item: "https://rateradar-web.vercel.app/",
            },
            {
              "@type": "ListItem",
              position: 2,
              name: `${bank} ${shortDate}`,
              item: `https://rateradar-web.vercel.app/meeting/${bank}-${iso}`,
            },
          ],
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: question,
              acceptedAnswer: { "@type": "Answer", text: answer },
            },
          ],
        }}
      />
      <nav className="mb-8 text-sm text-ink-mute">
        <Link href="/" className="hover:text-cut underline-offset-4 hover:underline">
          ← Back to all meetings
        </Link>
      </nav>

      {/* Hero */}
      <header className="mb-12">
        <SectionLabel>
          {bank === "FED"
            ? "Federal Reserve (FOMC)"
            : "European Central Bank (Governing Council)"}
        </SectionLabel>
        <h1 className="mt-3 font-serif text-5xl font-medium leading-tight tracking-tight text-ink sm:text-6xl">
          {formatLongDate(iso)}
        </h1>
        {!calendar?.completed && (
          <div className="mt-4 text-ink-mute">
            <MeetingCountdown bank={bank} meetingDate={iso} />
          </div>
        )}
        <h2 className="mt-6 font-serif text-2xl font-medium text-ink-soft">
          {question}
        </h2>
      </header>

      <Rule />

      <ForecastWindow
        expiresAt={data ? forecastExpiresAt(fed) : null}
        sourceDate={data?.source_date}
        capturedAt={data?.snapshot_at}
      >
        {calendar ? (
          <section className="my-10 space-y-4">
            <p className="max-w-2xl leading-relaxed">{answer}</p>
            <a className="block text-hold underline underline-offset-4" href={calendar.source}>{calendar.sourceLabel}</a>
            <Link className="block text-cut underline underline-offset-4" href={bank === "ECB" ? "/ecb" : "/fed"}>
              {bank === "ECB" ? "ECB" : "Fed"} decision calendar
            </Link>
          </section>
        ) : (
          <>
            {/* Key facts: rule-separated, no cards */}
            <section className="my-10 grid gap-8 border-y border-ink/15 py-8 sm:grid-cols-3">
              <div>
                <SectionLabel>Most likely</SectionLabel>
                <div className="mt-2 font-serif text-2xl font-medium text-ink">
                  {top.label === "Hold" ? "Hold rates" : `Move ${top.label}`}
                </div>
              </div>
              <div>
                <SectionLabel>Probability</SectionLabel>
                <div className="mt-2 font-serif text-2xl font-medium">
                  <span className="font-mono tabular-nums">
                    {(top.probability * 100).toFixed(1)}%
                  </span>
                </div>
                {deltaLabel && (
                  <div className="mt-1 font-mono text-xs tabular-nums text-ink-mute">
                    {deltaLabel}
                  </div>
                )}
              </div>
              <div>
                <SectionLabel>Data source</SectionLabel>
                <div className="mt-2 text-ink-soft">
                  Fed Funds Futures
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

            {/* Path context: prior + next meeting */}
            <section className="my-12">
              <SectionLabel>Meeting context</SectionLabel>
              <div className="mt-4">
                <MeetingContext prior={context.prior} next={context.next} />
              </div>
            </section>

            <Rule tone="soft" />

            {/* Full probability table + chart */}
            <section className="my-12">
              <SectionLabel>Full probability table</SectionLabel>
              <h2 className="mt-2 mb-6 font-serif text-3xl font-medium text-ink">
                Outcome distribution
              </h2>
              <ProbabilityTable data={data} history={history} showDetailLink={false} />
            </section>

            <Rule tone="soft" />
          </>
        )}

        {/* Share */}
        <section className="my-12">
          <SectionLabel>Share</SectionLabel>
          <div className="mt-4">
            <ShareButtons
              meetingId={`${bank}-${iso}`}
              title={calendar
                ? calendar.title
                : `Fed ${shortDate} · ${Math.round(top.probability * 100)}% ${top.label === "Hold" ? "hold" : `move ${top.label}`} · ${data.source_date} quotes`}
            />
          </div>
        </section>
      </ForecastWindow>

      <section className="my-10" aria-label="Advertisement">
        <AdSlot slot={AD_SLOTS.meeting} format="auto" />
      </section>

      <Rule />

      <section className="my-12">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <AppStoreBadge slug="meeting-detail" />
          <span className="max-w-sm text-sm leading-relaxed text-ink-mute">
            {calendar ? "Follow the Fed and ECB decision calendars on your iPhone." : (
              <>
                Follow this meeting on your phone and get{" "}
                <Link
                  href="/rate-cut-alerts"
                  className="text-cut underline-offset-4 hover:text-ink hover:underline"
                >
                  an alert when the odds move
                </Link>
                .
              </>
            )}
          </span>
        </div>
      </section>

      <footer className="mt-10 pt-8 text-sm text-ink-mute">
        <p>
          {bank === "ECB"
            ? "RateRadar lists published ECB rates and meeting dates. Forward odds are unavailable."
            : "RateRadar schedules two checks each weekday. Quotes and calculations can be delayed."} See{" "}
          <Link
            href="/methodology"
            className="text-cut hover:text-ink underline-offset-4 hover:underline"
          >
            methodology
          </Link>{" "}
          for the full calculation. Not financial advice.
        </p>
      </footer>
    </main>
  );
}
