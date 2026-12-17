import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdSlot } from "@/components/AdSlot";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { JsonLd } from "@/components/JsonLd";
import { MeetingContext } from "@/components/MeetingContext";
import { MeetingCountdown } from "@/components/MeetingCountdown";
import { ProbabilityTable } from "@/components/ProbabilityTable";
import { Rule } from "@/components/Rule";
import { SectionLabel } from "@/components/SectionLabel";
import { ShareButtons } from "@/components/ShareButtons";
import { AD_SLOTS } from "@/lib/ad-slots";
import { getMeetingById, getMeetingContext, getMeetingHistory } from "@/lib/data";
import { ECB_DECISION_ID, POLICY_REFERENCES, ecbMeetingCopy } from "@/lib/policy-rates";
import { MOCK_FED_PROBABILITIES } from "@/lib/mock-data";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const revalidate = 300;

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

async function getPageMeeting(id: string) {
  // The archive must survive the next snapshot, which only contains upcoming dates.
  if (id === ECB_DECISION_ID) {
    const iso = POLICY_REFERENCES.ECB.decisionISO;
    return { bank: "ECB" as const, iso, ecb: ecbMeetingCopy(iso, formatShortDate(iso)) };
  }
  const data = await getMeetingById(id);
  if (!data || MOCK_FED_PROBABILITIES.includes(data)) return null;
  const iso = data.meeting.meeting_date;
  if (data.meeting.bank_code === "ECB") {
    return { bank: "ECB" as const, iso, ecb: ecbMeetingCopy(iso, formatShortDate(iso)) };
  }
  const top = [...data.outcomes].sort((a, b) => b.probability - a.probability)[0];
  return top ? { bank: "FED" as const, iso, data, top } : null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const meeting = await getPageMeeting(id);
  if (!meeting) return { title: "Meeting not found" };
  const { bank, iso, top, ecb } = meeting;
  const date = formatShortDate(iso);

  const title =
    bank === "FED"
      ? `Will the Fed cut rates on ${date}?`
      : ecb.title;
  const description =
    bank === "FED"
      ? `Market-implied odds for the FOMC ${date} decision: ${Math.round(top.probability * 100)}% chance to ${top.label === "Hold" ? "hold" : `move ${top.label}`}. Available estimates with up to 60 days of history.`
      : ecb.answer;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      images: [bank === "FED" ? `/api/og/meeting/${id}` : "/api/og/default"],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [bank === "FED" ? `/api/og/meeting/${id}` : "/api/og/default"],
    },
    alternates: {
      canonical: `/meeting/${id}`,
    },
  };
}

export default async function MeetingPage({ params }: PageProps) {
  const { id } = await params;
  const meeting = await getPageMeeting(id);
  if (!meeting) notFound();
  const { bank, iso, ecb, data, top } = meeting;

  const [history, context] = await Promise.all([
    bank === "FED" ? getMeetingHistory(id, 60) : [],
    bank === "FED" ? getMeetingContext(id) : { prior: null, next: null },
  ]);
  const shortDate = formatShortDate(iso);
  const question =
    bank === "FED"
      ? `Will the Fed cut rates on ${shortDate}?`
      : ecb.question;
  const answer =
    bank === "FED"
      ? `Markets price a ${Math.round(top.probability * 100)}% chance the Fed will ${top.label === "Hold" ? "hold rates" : `move ${top.label}`} at the ${shortDate} FOMC meeting.`
      : ecb.answer;

  // Find a dated baseline. A month of observations can have multiple runs per day.
  const topSeries = top && history.find((s) => s.delta_bps === top.delta_bps);
  const cutoff = data ? Date.parse(data.snapshot_at) - 30 * 86400000 : 0;
  const then = topSeries?.series.findLast((point) => Date.parse(point.snapshot_at) <= cutoff);
  const delta = then && top && top.probability - then.probability;
  const deltaLabel = then && delta && Math.abs(delta) > 0.01
    ? `${delta > 0 ? "+" : ""}${(delta * 100).toFixed(0)} percentage points since ${then.snapshot_at.slice(0, 10)}`
    : null;

  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: ecb?.title ?? `${bank} ${shortDate} rate decision`,
          description: answer,
          ...(ecb && { citation: ecb.source }),
          author: { "@type": "Organization", name: "RateRadar" },
          publisher: { "@type": "Organization", name: "RateRadar" },
          mainEntityOfPage: `https://rateradar-web.vercel.app/meeting/${id}`,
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
              item: `https://rateradar-web.vercel.app/meeting/${id}`,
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
        {!ecb?.completed && (
          <div className="mt-4 text-ink-mute">
            <MeetingCountdown meetingDate={iso} />
          </div>
        )}
        <h2 className="mt-6 font-serif text-2xl font-medium text-ink-soft">
          {question}
        </h2>
      </header>

      <Rule />

      {bank === "ECB" ? (
        <section className="my-10 space-y-4">
          <p className="max-w-2xl leading-relaxed">{answer}</p>
          <a className="block text-hold underline underline-offset-4" href={ecb.source}>{ecb.sourceLabel}</a>
          <Link className="block text-cut underline underline-offset-4" href="/ecb">ECB decision calendar</Link>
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
            meetingId={id}
            title={bank === "ECB" ? ecb.title : `${bank} ${shortDate} · ${Math.round(top.probability * 100)}% ${top.label === "Hold" ? "hold" : `move ${top.label}`}`}
          />
        </div>
      </section>

      <section className="my-10" aria-label="Advertisement">
        <AdSlot slot={AD_SLOTS.meeting} format="auto" />
      </section>

      <Rule />

      <section className="my-12">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <AppStoreBadge slug="meeting-detail" />
          <span className="max-w-sm text-sm leading-relaxed text-ink-mute">
            {bank === "ECB" ? "Follow the ECB calendar and Fed estimates on your iPhone." : (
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
            : "Probabilities are recomputed twice per business day, after the European close and after the US close."} See{" "}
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
