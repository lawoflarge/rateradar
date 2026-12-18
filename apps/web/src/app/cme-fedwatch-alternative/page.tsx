import type { Metadata } from "next";
import Link from "next/link";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { JsonLd } from "@/components/JsonLd";
import { Rule } from "@/components/Rule";
import { SectionLabel } from "@/components/SectionLabel";

const BASE_URL = "https://rateradar-web.vercel.app";

export const metadata: Metadata = {
  title: "CME FedWatch Alternative for iPhone",
  description:
    "Compare CME FedWatch and RateRadar for tracking Fed rate cuts, historical probabilities, iPhone alerts and ECB decision dates.",
  alternates: { canonical: "/cme-fedwatch-alternative" },
  openGraph: {
    title: "CME FedWatch alternative for iPhone · RateRadar",
    description:
      "Compare FedWatch history and contract data with RateRadar’s iPhone reminders, adjustable alerts and ECB calendar.",
    type: "website",
    images: ["/api/og/default"],
  },
};

interface Row {
  aspect: string;
  fedwatch: string;
  rateradar: string;
}

const ROWS: Row[] = [
  {
    aspect: "Who publishes it",
    fedwatch:
      "CME Group publishes FedWatch using 30-Day Fed Funds futures.",
    rateradar:
      "RateRadar calculates independent estimates from futures quotes retrieved through yfinance.",
  },
  {
    aspect: "Calculation",
    fedwatch:
      "Uses a probability tree to model potential Fed target rates across meetings.",
    rateradar:
      "Uses five possible rate moves per meeting and weights the two closest to the implied rate.",
  },
  {
    aspect: "Contract depth",
    fedwatch:
      "Lists futures prices alongside probabilities for scheduled meetings.",
    rateradar:
      "Shows estimates for consecutive decisions, stopping at the first missing or unreliable calculation.",
  },
  {
    aspect: "Cost",
    fedwatch: "Free on the web.",
    rateradar: "Free on the App Store, no in-app purchases. Carries ads.",
  },
  {
    aspect: "On a phone",
    fedwatch: "Open the FedWatch Tool in a browser.",
    rateradar: "Use the native iPhone app or web dashboard.",
  },
  {
    aspect: "History of the odds",
    fedwatch:
      "Includes a historical chart and downloadable data for up to a year.",
    rateradar:
      "Charts up to 60 days of available estimates for a Fed decision.",
  },
  {
    aspect: "ECB alongside the Fed",
    fedwatch: "FedWatch covers FOMC decisions.",
    rateradar:
      "Both calendars in one app. ECB coverage includes published rates and decision dates. Only the Fed has market-implied estimates.",
  },
  {
    aspect: "Alerts",
    fedwatch: "CME offers email updates about the FOMC.",
    rateradar:
      "iPhone reminders and optional alerts for changes in the leading Fed estimate. Delivery depends on iOS.",
  },
  {
    aspect: "Comparing dates",
    fedwatch: "Compare the displayed estimate with a day, a week or a month earlier.",
    rateradar: "Two checks are scheduled each weekday. Quotes can be delayed, and the next Fed decision ends the current set of estimates.",
  },
];

export default function FedWatchAlternativePage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${BASE_URL}/` },
            {
              "@type": "ListItem",
              position: 2,
              name: "CME FedWatch alternative",
              item: `${BASE_URL}/cme-fedwatch-alternative`,
            },
          ],
        }}
      />

      <nav className="mb-8 text-sm text-ink-mute">
        <Link href="/" className="underline-offset-4 hover:text-cut hover:underline">
          Home
        </Link>{" "}
        / <span className="text-ink">CME FedWatch alternative</span>
      </nav>

      <header className="mb-10">
        <SectionLabel>Comparison</SectionLabel>
        <h1 className="mt-3 max-w-3xl font-serif text-5xl font-medium leading-[1.05] tracking-tight text-ink sm:text-6xl">
          CME FedWatch alternative for iPhone
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">
          Both tools show how expectations for a Fed decision change over
          time. FedWatch has a longer history and contract data. RateRadar
          puts meeting reminders, adjustable alerts and an ECB calendar on
          your iPhone.
        </p>
        <div className="mt-7">
          <AppStoreBadge slug="alt-fedwatch-hero" priority />
        </div>
      </header>

      <Rule />

      <section className="my-12">
        <SectionLabel>Where FedWatch wins</SectionLabel>
        <h2 className="mt-2 font-serif text-3xl font-medium leading-tight text-ink">
          Check a contract or download a year of history
        </h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink-soft">
          Select an FOMC meeting in FedWatch to compare target rate
          probabilities over time. The{" "}
          <a
            href="https://www.cmegroup.com/tools-information/quikstrike/cme-fedwatch-tool-user-guide.html"
            className="text-hold underline underline-offset-4"
          >
            CME FedWatch user guide
          </a>{" "}
          explains where to find historical charts, downloads and the
          futures prices behind the estimates.
        </p>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink-soft">
          RateRadar calculates its own estimates. A quote from an earlier
          session or a different assumption about later meetings can produce
          different odds. Check the meeting date and quote date before
          comparing numbers.
        </p>
      </section>

      <Rule tone="soft" />

      <section className="my-12">
        <SectionLabel>Where a phone app helps</SectionLabel>
        <h2 className="mt-2 font-serif text-3xl font-medium leading-tight text-ink">
          Set an alert for a change that matters to you
        </h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink-soft">
          Suppose a hold remains the leading outcome and its estimated
          probability moves from 60% to 68%. That eight-percentage-point
          change can trigger a RateRadar alert at the default threshold.
          Open the meeting to see whether the move happened in one step
          or over several saved estimates.
        </p>
      </section>

      <Rule tone="soft" />

      <section className="my-12">
        <SectionLabel>Side by side</SectionLabel>
        <h2 className="mt-2 mb-6 font-serif text-3xl font-medium leading-tight text-ink">
          Compare data, history and alerts
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
            <caption className="sr-only">
              Comparison of the CME FedWatch Tool and the RateRadar iPhone app.
            </caption>
            <thead>
              <tr className="border-b border-ink/25">
                <th scope="col" className="py-3 pr-4 font-mono text-xs uppercase tracking-wider text-ink-mute">
                  Aspect
                </th>
                <th scope="col" className="py-3 pr-4 font-mono text-xs uppercase tracking-wider text-ink-mute">
                  CME FedWatch
                </th>
                <th scope="col" className="py-3 pr-4 font-mono text-xs uppercase tracking-wider text-ink-mute">
                  RateRadar
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.aspect} className="border-b border-ink/10 align-top">
                  <th scope="row" className="py-4 pr-4 font-medium text-ink">
                    {r.aspect}
                  </th>
                  <td className="py-4 pr-4 leading-relaxed text-ink-soft">
                    {r.fedwatch}
                  </td>
                  <td className="py-4 pr-4 leading-relaxed text-ink-soft">
                    {r.rateradar}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-ink-mute">
          A missing estimate means RateRadar lacks a usable quote or calculation
          for that decision. The official calendar is still available.
        </p>
      </section>

      <Rule tone="soft" />

      <section className="my-12">
        <SectionLabel>Which to use</SectionLabel>
        <h2 className="mt-2 font-serif text-3xl font-medium leading-tight text-ink">
          Choose by the question you need to answer
        </h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink-soft">
          For CME’s own probability estimates and historical downloads,
          open FedWatch. For a reminder before a decision or an alert
          when the leading Fed estimate changes, set your preferences
          in RateRadar.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <AppStoreBadge slug="alt-fedwatch-footer" />
          <span className="text-sm text-ink-mute">
            Free. No account, no in-app purchases.
          </span>
        </div>
      </section>

      <Rule />

      <footer className="mt-10 pt-8 text-sm leading-relaxed text-ink-mute">
        <p>
          Read on: the{" "}
          <Link
            href="/fed-rate-tracker-app"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            app in detail
          </Link>
          ,{" "}
          <Link
            href="/rate-cut-alerts"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            how the alerts work
          </Link>
          , the{" "}
          <Link
            href="/methodology"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            calculation itself
          </Link>
          , or the{" "}
          <Link
            href="/"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            Fed and ECB dashboard
          </Link>
          .
        </p>
        <p className="mt-4">
          CME Group and FedWatch are trademarks of their respective owner.
          RateRadar is not affiliated with, endorsed by, or connected to CME
          Group. Nothing here is financial advice.
        </p>
      </footer>
    </main>
  );
}
