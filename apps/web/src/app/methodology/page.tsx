import type { Metadata } from "next";
import Link from "next/link";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { JsonLd } from "@/components/JsonLd";

export const metadata: Metadata = {
  title: "Methodology · how RateRadar calculates probabilities",
  description:
    "How RateRadar estimates Fed rate odds using futures prices, tracks probability history and uses the ECB deposit rate as a reference.",
  alternates: { canonical: "/methodology" },
};

export default function MethodologyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Dataset",
          name: "RateRadar Fed rate-decision probability history",
          description:
            "Historical time series of Federal Reserve rate estimates derived from market prices, with a separate ECB deposit rate reference.",
          creator: { "@type": "Organization", name: "RateRadar" },
          url: "https://rateradar-web.vercel.app/methodology",
          isAccessibleForFree: true,
        }}
      />
      <header className="mb-10">
        <h1 className="font-serif text-5xl font-medium tracking-tight text-ink">
          Methodology
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-ink-soft">
          How every probability on RateRadar is derived. If you can&apos;t trust the
          math, you can&apos;t trust the product.
        </p>
      </header>

      <article>
        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          1. What we&apos;re computing
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          For Federal Reserve meetings with suitable futures data, we estimate
          the probability of each modeled outcome. One basis point equals
          0.01 percentage points. A move of 25 basis points changes the rate
          by a quarter of a percentage point. We keep snapshots so readers
          can compare estimates over time.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          2. Data sources
        </h2>
        <ul className="my-4 list-disc space-y-2 pl-6 text-lg leading-relaxed text-ink-soft">
          <li>
            <strong className="text-ink">Fed:</strong> 30-Day Fed Funds Futures
            (symbol{" "}
            <code className="rounded-none border border-ink/15 bg-cream-soft px-1 font-mono text-sm">
              ZQ
            </code>
            ), quoted on CME Globex. Pulled via free market-data providers;
            fallbacks include Stooq and FRED.
          </li>
          <li>
            <strong className="text-ink">ECB</strong> · The source is the published
            deposit facility rate, with the euro short-term rate as a reference.
            These are spot data. A flat reference through future meetings does
            not tell us what markets expect the Governing Council to decide.
          </li>
          <li>
            <strong className="text-ink">Meeting calendars:</strong> sourced from{" "}
            <a
              href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"
              className="text-cut hover:text-ink underline-offset-4 hover:underline"
            >
              federalreserve.gov
            </a>{" "}
            and{" "}
            <a
              href="https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html"
              className="text-cut hover:text-ink underline-offset-4 hover:underline"
            >
              ecb.europa.eu
            </a>
            . Validated annually.
          </li>
        </ul>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          3. Futures → implied rate
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          The Fed Funds Futures contract settles to the arithmetic average of
          daily effective Fed Funds rates during its contract month. The
          CME-standard transformation is:
        </p>
        <pre className="my-4 overflow-x-auto rounded-none border border-ink/15 bg-cream-soft p-4 font-mono text-sm text-ink">
{`implied_monthly_average_rate = 100 − contract_price`}
        </pre>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          When the next month has no scheduled meeting and its contract is
          available, we use that month’s implied average as the rate after
          the decision. Otherwise we solve within the meeting month.
          For a meeting on day <em>d</em> of <em>N</em> days, the model uses
        </p>
        <pre className="my-4 overflow-x-auto rounded-none border border-ink/15 bg-cream-soft p-4 font-mono text-sm text-ink">
{`monthly_avg = (d/N) · r_before + ((N−d)/N) · r_after`}
        </pre>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          Solving for <em>r_after</em> from the observed monthly-average gives
          the market-implied post-meeting rate.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          4. Implied rate → outcome probabilities
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          We use the CME&apos;s standard step-function decomposition. Given a
          finite set of possible outcomes with post-meeting rates{" "}
          {"{o₁, o₂, ..., oₖ}"} and the observed expected post-meeting rate{" "}
          <em>E[r]</em>, we distribute probability mass over the two outcomes
          adjacent to <em>E[r]</em> via linear interpolation, clamped and
          renormalized:
        </p>
        <pre className="my-4 overflow-x-auto rounded-none border border-ink/15 bg-cream-soft p-4 font-mono text-sm text-ink">
{`p_cut  = (r_hold − E[r]) / (r_hold − r_cut)
p_hold = 1 − p_cut`}
        </pre>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          Three+ outcomes extend the same principle using consecutive
          adjacent-pair decomposition.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          5. Update cadence
        </h2>
        <ul className="my-4 list-disc space-y-2 pl-6 text-lg leading-relaxed text-ink-soft">
          <li>
            Snapshots run twice per business day: once after the European close
            and once after the US close.
          </li>
          <li>
            Every snapshot carries the timestamp it was computed at, so a number
            never pretends to be fresher than it is.
          </li>
          <li>
            Historical retention: snapshots are kept, and the app charts the
            last 60 days per meeting.
          </li>
          <li>
            What we do not promise is tick-level freshness. These are
            end-of-session numbers, not a trading feed.
          </li>
        </ul>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          6. Validation
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          We do not check ourselves against CME FedWatch, because reading that
          page programmatically is exactly the thing we promised not to do.
          Validation runs the other way round: the probability math is covered
          by unit tests on its own, and a diff engine scores what we published
          before each past meeting against the outcome the committee actually
          delivered. That scoreboard is the honest measure, since it grades the
          forecast rather than its agreement with another tool.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          7. Limits of the estimates
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          Near the end of a month, a small difference in the contract price can
          dominate an estimate based on just a few remaining days. The pipeline
          skips an unstable calculation or an implausible move. A missing
          estimate leaves a gap. It does not mean a hold is certain.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          8. Not financial advice
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          RateRadar shows what the market is pricing. It doesn&apos;t predict what
          central banks will actually decide. Nothing here is a recommendation
          to trade, invest, or change your financial plans.
        </p>

        <div className="mt-12 border-t border-ink/15 pt-8">
          <p className="max-w-2xl text-lg leading-relaxed text-ink-soft">
            The same math runs inside the{" "}
            <Link
              href="/fed-rate-tracker-app"
              className="text-cut hover:text-ink underline-offset-4 hover:underline"
            >
              iPhone app
            </Link>
            , with the methodology version stamped on every snapshot.
          </p>
          <div className="mt-5">
            <AppStoreBadge slug="methodology" />
          </div>
        </div>
      </article>
    </main>
  );
}
