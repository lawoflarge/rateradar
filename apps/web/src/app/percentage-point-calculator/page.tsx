import type { Metadata } from "next";
import Link from "next/link";
import { AppScreenshot } from "@/components/AppScreenshot";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { SectionLabel } from "@/components/SectionLabel";
import ProbabilityComparison from "./ProbabilityComparison";

const title = "Percentage point calculator for Fed rate odds";
const description = "Compare two probabilities. See why a move from 40% to 48% is 8 percentage points and a 20% relative increase. Try your own pair of snapshots.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/percentage-point-calculator" },
  openGraph: { title, description, type: "article", images: ["/api/og/default"] },
};

export default function PercentagePointPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-6 sm:py-16">
      <header className="mb-7">
        <SectionLabel>Fed rate odds · Worked example</SectionLabel>
        <h1 className="mt-3 max-w-2xl font-serif text-4xl leading-tight tracking-tight sm:text-6xl">
          Percentage point calculator
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
          A move from <strong>40% to 48%</strong> adds <strong>8 percentage points</strong>.
          Relative to the earlier 40%, that’s a <strong>20% increase</strong>.
        </p>
      </header>
      <ProbabilityComparison />
      <p className="mt-3 text-sm text-ink-mute">
        The starting numbers are examples. Results are rounded to one decimal place.
        Your inputs stay on this page.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-l-2 border-cut pl-4">
        <p className="max-w-xs text-sm leading-relaxed">
          Use a point difference as your threshold for changes in Fed estimates on iPhone.
        </p>
        <AppStoreBadge slug="points-example" />
      </div>
      <section className="my-12 grid items-start gap-8 sm:grid-cols-[1fr_200px]">
        <div>
          <h2 className="font-serif text-3xl leading-tight tracking-tight">
            Compare the same decision twice
          </h2>
          <p className="mt-4 leading-relaxed text-ink-soft">
            Pick one meeting and one outcome, such as a quarter-point cut.
            Read that outcome’s probability at two dates on the history chart.
            Comparing a cut on Monday with a hold on Friday answers a different question.
          </p>
          <dl className="my-6 divide-y divide-rule-soft border-y border-rule-soft">
            <div className="py-4">
              <dt className="font-medium">Percentage points</dt>
              <dd>Subtract the earlier percentage from the later one.</dd>
              <dd className="mt-1 font-mono">48 − 40 = 8</dd>
            </div>
            <div className="py-4">
              <dt className="font-medium">Relative percent change</dt>
              <dd>Divide the difference by the earlier percentage, then multiply by 100.</dd>
              <dd className="mt-1 font-mono">(8 ÷ 40) × 100 = 20%</dd>
            </div>
          </dl>
          <p className="leading-relaxed text-ink-soft">
            At zero there’s no starting amount to divide by. You can still report
            the point difference. The move from 0% to 8% adds 8 percentage points.
          </p>
          <p className="mt-5 leading-relaxed text-ink-soft">
            RateRadar shows up to 60 days of snapshots per meeting. Its{" "}
            <Link href="/rate-cut-alerts" className="underline underline-offset-4">
              iPhone alerts
            </Link>{" "}
            use percentage points for changes in the leading outcome. A change
            of leader can also trigger an alert.
          </p>
        </div>
        <figure className="mx-auto w-full max-w-[200px]">
          <AppScreenshot id="02" sizes="200px" />
          <figcaption className="mt-3 text-sm text-ink-mute">
            Version 1.4 preview. The alert threshold is set to eight percentage points.
          </figcaption>
        </figure>
      </section>
      <aside className="max-w-2xl border-t border-rule-soft pt-6 text-sm leading-relaxed text-ink-soft">
        The <a className="underline underline-offset-4" href="https://www.federalreserve.gov/econres/notes/feds-notes/new-way-to-visualize-the-evolution-of-monetary-policy-expectations-20190920.html">Federal Reserve’s analysis of policy expectations</a>{" "}
        illustrates how market-implied probabilities move over time. A shift in
        those estimates does not change the policy rate. The{" "}
        <a className="underline underline-offset-4" href="https://service-manual.ons.gov.uk/content/numbers/percentages">Office for National Statistics</a>{" "}
        also explains the difference between percentages and percentage points.
      </aside>
    </main>
  );
}
