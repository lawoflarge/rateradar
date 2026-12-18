import type { Metadata } from "next";
import Link from "next/link";
import { AppScreenshot } from "@/components/AppScreenshot";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { JsonLd } from "@/components/JsonLd";
import { Rule } from "@/components/Rule";
import { SectionLabel } from "@/components/SectionLabel";

const BASE_URL = "https://rateradar-web.vercel.app";

export const metadata: Metadata = {
  title: "Fed Rate Tracker App for iPhone",
  description:
    "View Fed rate decision estimates, up to 60 days of probability history and ECB meeting dates. See app screenshots and set alerts on iPhone.",
  alternates: { canonical: "/fed-rate-tracker-app" },
  openGraph: {
    title: "Fed Rate Tracker App for iPhone · RateRadar",
    description:
      "Fed decision odds, market history and ECB decision dates on your iPhone.",
    type: "website",
    images: ["/api/og/default"],
  },
};

const SCREENS = [
  {
    id: "01",
    title: "Find the next decision",
    body: "Which comes first, the Fed or the ECB? The dashboard highlights the next announcement, shows the other bank’s date and lists both policy rates.",
  },
  {
    id: "02",
    title: "Set a reminder",
    body: "Enable notifications to get a reminder the evening before and the morning of each decision. For Fed estimates, you can also choose a shift threshold from 5 to 25 percentage points.",
  },
  {
    id: "03",
    title: "Compare the two rates",
    body: "The Fed announces a target range. The ECB publishes a deposit rate. Check the effective dates before comparing them. A change can take effect days after the announcement.",
  },
  {
    id: "04",
    title: "Catch the daylight saving change",
    body: "Berlin and Washington change their clocks on different Sundays. The March 17, 2027 Fed decision is scheduled for 7 PM in Berlin, one hour earlier than the January meeting.",
  },
  {
    id: "05",
    title: "Look up the ECB schedule",
    body: "See the published deposit rate, any announced change and the upcoming decision dates. RateRadar links to the official statement for details.",
  },
  {
    id: "06",
    title: "Translate the jargon",
    body: "A 25 basis point move takes a rate from 4.00% to 4.25% or to 3.75%. Look up terms like FOMC and target range in the glossary.",
  },
] as const;

const FAQ = [
  {
    q: "Is there a free app to track Fed interest rate decisions?",
    a: "Yes. RateRadar is free to download from the App Store, has no in-app purchases and no subscription, and needs no account. It is funded by advertising, which appears inside the app.",
  },
  {
    q: "What iPhone do I need?",
    a: "RateRadar requires iOS 17 or later. It is an iPhone app; there is no iPad-specific layout, no Apple Watch app, and no home screen widget at this point.",
  },
  {
    q: "How often do the numbers update?",
    a: "RateRadar schedules two checks each weekday. Quotes can arrive late. The quote date identifies the trading session, while the snapshot time shows when RateRadar calculated the estimate.",
  },
  {
    q: "Does the app cover the ECB as well as the Fed?",
    a: "Yes. Fed estimates use 30-Day Fed Funds Futures. The ECB view covers meeting dates and published rates. RateRadar has no forward pricing feed for the euro area.",
  },
];

export default function FedRateTrackerAppPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${BASE_URL}/` },
            {
              "@type": "ListItem",
              position: 2,
              name: "Fed rate tracker app",
              item: `${BASE_URL}/fed-rate-tracker-app`,
            },
          ],
        }}
      />

      <nav className="mb-8 text-sm text-ink-mute">
        <Link href="/" className="underline-offset-4 hover:text-cut hover:underline">
          Home
        </Link>{" "}
        / <span className="text-ink">Fed rate tracker app</span>
      </nav>

      <header className="mb-10">
        <SectionLabel>iPhone app</SectionLabel>
        <h1 className="mt-3 max-w-3xl font-serif text-5xl font-medium leading-[1.05] tracking-tight text-ink sm:text-6xl">
          Fed rate tracker app for iPhone
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">
          Find the next Fed or ECB announcement and choose when to get a reminder.
          When fresh Fed estimates are available, compare up to 60 days of snapshots.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          <AppStoreBadge slug="app-hero" priority />
          <span className="text-sm text-ink-mute">
            Free. No account, no in-app purchases. iOS 17 or later.
          </span>
        </div>
      </header>

      <Rule />

      <section className="my-12">
        <SectionLabel>Version 1.4 preview · December 18, 2026 · Tap to enlarge</SectionLabel>
        <div className="mt-8 space-y-12">
          {SCREENS.map((s, i) => (
            <article
              key={s.id}
              className="grid items-center gap-6 sm:grid-cols-[210px_1fr] sm:gap-12"
            >
              <div className="mx-auto w-full max-w-[236px] sm:max-w-[210px]">
                <AppScreenshot id={s.id} sizes="(max-width: 639px) 236px, 210px" priority={i === 0} />
              </div>
              <div>
                <h2 className="font-serif text-2xl font-medium leading-tight text-ink">
                  {s.title}
                </h2>
                <p className="mt-3 max-w-xl leading-relaxed text-ink-soft">
                  {s.body}
                </p>
                {s.id === "02" && (
                  <Link className="mt-4 inline-block text-hold underline underline-offset-4" href="/percentage-point-calculator">
                    Compare two probabilities
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      <Rule tone="soft" />

      <section className="my-12">
        <SectionLabel>Coverage</SectionLabel>
        <h2 className="mt-2 font-serif text-3xl font-medium leading-tight text-ink">
          When estimates are available
        </h2>
        <ul className="mt-6 list-disc space-y-3 pl-6 leading-relaxed text-ink-soft">
          <li>
            <strong className="text-ink">Estimates depend on a model.</strong>{" "}
            RateRadar uses futures prices to estimate the chance of a Fed
            cut, hold or hike. The actual decision can differ. Nothing here
            is financial advice.
          </li>
          <li>
            <strong className="text-ink">Scheduled updates.</strong> Estimates
            can lag the market. At a Fed announcement, the current estimates
            expire. New ones require quotes from a later trading session.
          </li>
          <li>
            <strong className="text-ink">ECB coverage.</strong>{" "}
            RateRadar shows Governing Council meeting dates and the published
            deposit facility rate. Forward market odds are unavailable for the ECB.
          </li>
          <li>
            <strong className="text-ink">It carries ads.</strong> That is how a
            free app with a running data pipeline pays for itself. There is no
            paid tier that removes them.
          </li>
          <li>
            <strong className="text-ink">There is no widget.</strong> Alerts and
            the app itself are the ways in; there is no home screen widget and
            no Apple Watch app.
          </li>
        </ul>
      </section>

      <Rule tone="soft" />

      <section className="my-12">
        <SectionLabel>Where the numbers come from</SectionLabel>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink-soft">
          RateRadar calculates Fed probabilities from dated 30-Day Fed Funds
          futures quotes retrieved through yfinance. The ECB view shows the
          published deposit facility rate. Decision dates come from the
          Federal Reserve and European Central Bank calendars. See the{" "}
          <Link
            href="/methodology"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            methodology page
          </Link>
          , and the terms are defined in the{" "}
          <Link
            href="/glossary"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            glossary
          </Link>
          .
        </p>
      </section>

      <Rule tone="soft" />

      <section className="my-12" aria-labelledby="app-faq">
        <SectionLabel>FAQ</SectionLabel>
        <h2
          id="app-faq"
          className="mt-2 font-serif text-3xl font-medium leading-tight text-ink"
        >
          Questions people ask before downloading
        </h2>
        <dl className="mt-8 space-y-8">
          {FAQ.map((f) => (
            <div key={f.q}>
              <dt className="font-serif text-xl font-medium text-ink">{f.q}</dt>
              <dd className="mt-2 max-w-2xl leading-relaxed text-ink-soft">
                {f.a}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <Rule />

      <section className="my-12">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <AppStoreBadge slug="app-footer" />
          <span className="text-sm text-ink-mute">
            Free on the App Store. iOS 17 or later.
          </span>
        </div>
        <p className="mt-6 max-w-2xl text-sm leading-relaxed text-ink-mute">
          Related reading:{" "}
          <Link
            href="/rate-cut-alerts"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            how the rate cut alerts work
          </Link>
          ,{" "}
          <Link
            href="/cme-fedwatch-alternative"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            how this compares to CME FedWatch
          </Link>
          , the{" "}
          <Link
            href="/fed"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            next FOMC meeting
          </Link>
          , and the{" "}
          <Link
            href="/"
            className="text-cut underline-offset-4 hover:text-ink hover:underline"
          >
            Fed and ECB dashboard
          </Link>
          .
        </p>
      </section>
    </main>
  );
}
