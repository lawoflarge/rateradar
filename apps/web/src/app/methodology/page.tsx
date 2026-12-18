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
          How RateRadar turns Fed Funds futures prices into estimates for a
          cut, hold or hike, and why some meetings have no estimate.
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
            <strong className="text-ink">Federal Reserve.</strong> RateRadar
            uses yfinance to retrieve dated quotes for 30-Day Fed Funds futures
            (symbol{" "}
            <code className="rounded-none border border-ink/15 bg-cream-soft px-1 font-mono text-sm">
              ZQ
            </code>
            ). The quotes can be delayed. RateRadar calculates its own
            estimates from the available prices.
          </li>
          <li>
            <strong className="text-ink">European Central Bank.</strong> RateRadar
            shows the published deposit facility rate and the decision calendar.
            A rate change can take effect after the announcement. RateRadar
            does not publish ECB cut, hold or hike probabilities.
          </li>
          <li>
            <strong className="text-ink">Decision dates.</strong> See the official calendars at{" "}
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
            .
          </li>
        </ul>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          3. Futures → implied rate
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          A 30-Day Fed Funds futures price implies an average effective
          federal funds rate for the contract month. Subtracting the quoted
          price from 100 gives that implied rate as a percentage.
        </p>
        <pre className="my-4 overflow-x-auto rounded-none border border-ink/15 bg-cream-soft p-4 font-mono text-sm text-ink">
{`implied_monthly_average_rate = 100 − contract_price`}
        </pre>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          When the calendar confirms that the next month has no rate decision
          and a quote is available, we can use that month’s implied average
          to estimate the rate after the meeting. Otherwise we use the
          meeting month when enough days remain.
          For a meeting on day <em>d</em> of <em>N</em> days, the model uses
        </p>
        <pre className="my-4 overflow-x-auto rounded-none border border-ink/15 bg-cream-soft p-4 font-mono text-sm text-ink">
{`monthly_avg = (d/N) · r_before + ((N−d)/N) · r_after`}
        </pre>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          We start with the midpoint of the Fed’s target range. The implied
          rate after one meeting becomes the starting rate for the next.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          4. Implied rate → outcome probabilities
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          The model considers a hold and cuts or hikes of 25 or 50 basis
          points. It divides the probability between the two outcomes
          surrounding the implied rate. If the implied rate falls between
          a 25-basis-point cut and a hold, we use the following weights.
        </p>
        <pre className="my-4 overflow-x-auto rounded-none border border-ink/15 bg-cream-soft p-4 font-mono text-sm text-ink">
{`p_cut  = (r_hold − E[r]) / (r_hold − r_cut)
p_hold = 1 − p_cut`}
        </pre>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          An implied move halfway between those two outcomes gives each a
          50% weight. Other outcomes receive zero weight under this model.
          That assumption can understate the chance of a larger surprise.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          5. When estimates update
        </h2>
        <ul className="my-4 list-disc space-y-2 pl-6 text-lg leading-relaxed text-ink-soft">
          <li>
            Two checks are scheduled each weekday. In Berlin, the winter
            times are 19:00 and 23:00. In summer they are 20:00 and midnight
            at the start of the following day. Jobs and quotes can arrive late.
          </li>
          <li>
            The quote date (<code>source_date</code>) identifies the New York
            trading session. The snapshot time records when RateRadar calculated
            the estimate. A new calculation can use the same dated quote.
          </li>
          <li>
            A quote can be at most four New York calendar days old. A
            calculation expires after 96 hours or at the next scheduled Fed
            announcement, whichever comes first.
          </li>
          <li>
            At the announcement, estimates for later meetings expire too.
            A daily quote from the decision date can include trading before
            the release, so RateRadar waits for a later trading session.
          </li>
        </ul>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          6. What the checks cover
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          RateRadar checks that the contracts use one quote date and that
          the five outcome probabilities add up to 100% within rounding
          limits. The chart shows up to 60 days of saved estimates from
          before a decision. We have no verified historical accuracy score
          to report.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          7. Limits of the estimates
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          Near the end of a month, a small difference in the contract price can
          dominate an estimate based on just a few remaining days. When a
          quote is missing or a calculation is unstable, the forecast stops
          at the first meeting we cannot estimate. The calendar remains
          available. A missing estimate gives no evidence for a hold.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          8. Not financial advice
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          RateRadar estimates how futures markets price Fed decisions.
          Actual decisions can differ. Nothing here is a recommendation
          to trade, invest, or change your financial plans.
        </p>

        <div className="mt-12 border-t border-ink/15 pt-8">
          <p className="max-w-2xl text-lg leading-relaxed text-ink-soft">
            Compare saved Fed estimates in the{" "}
            <Link
              href="/fed-rate-tracker-app"
              className="text-cut hover:text-ink underline-offset-4 hover:underline"
            >
              iPhone app
            </Link>
            {" "}and choose when a change merits an alert.
          </p>
          <div className="mt-5">
            <AppStoreBadge slug="methodology" />
          </div>
        </div>
      </article>
    </main>
  );
}
