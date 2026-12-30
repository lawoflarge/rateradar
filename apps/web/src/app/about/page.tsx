import type { Metadata } from "next";
import Link from "next/link";
import { AppStoreBadge } from "@/components/AppStoreBadge";

export const metadata: Metadata = {
  title: "About RateRadar",
  description:
    "How RateRadar estimates Fed probabilities, displays ECB decision dates and helps you read historical changes on the web and iPhone.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 [overflow-wrap:anywhere]">
      <header className="mb-10">
        <h1 className="font-serif text-[clamp(1.5rem,1.25rem+4.5vw,3rem)] leading-tight font-medium tracking-tight text-ink">
          About RateRadar
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-ink-soft">
          See what is priced in before the meeting, on the web and on iPhone.
        </p>
        <div className="mt-7">
          <AppStoreBadge slug="about-hero" priority />
        </div>
        <a
          href="#support"
          className="mt-4 inline-flex min-h-11 items-center text-hold underline underline-offset-4 hover:text-ink"
        >
          Get help with RateRadar
        </a>
      </header>

      <article>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          A single estimate tells you little about the week that came before it.
          RateRadar keeps up to 60 days of observations per Fed meeting. Pick a
          decision, follow one outcome on the chart and compare the same outcome
          at two dates. The{" "}
          <Link
            href="/fed-rate-tracker-app"
            className="text-hold underline underline-offset-4 hover:text-ink"
          >
            native iPhone app
          </Link>{" "}
          is live on the App Store and adds{" "}
          <Link
            href="/rate-cut-alerts"
            className="text-hold underline underline-offset-4 hover:text-ink"
          >
            meeting reminders and sharp move alerts
          </Link>
          . There is no home screen widget yet.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          Where the numbers come from
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          RateRadar estimates Fed odds from 30-Day Fed Funds Futures. The ECB
          view shows a calendar and a published deposit rate. The{" "}
          <Link href="/methodology" className="text-hold underline underline-offset-4">
            methodology
          </Link>{" "}
          explains which inputs go into the model, and when an estimate may be missing.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          How we stay free
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          The iPhone app is free to download and includes advertising.
          There is no subscription or in-app purchase.
        </p>

        <section id="support" aria-labelledby="support-title" className="mt-12 scroll-mt-24">
          <h2 id="support-title" className="mb-4 font-serif text-2xl font-medium text-ink">
            RateRadar support
          </h2>
          <p className="my-4 text-lg leading-relaxed text-ink-soft">
            Missed an alert? Check that RateRadar can send notifications in
            iPhone Settings. Then open Alerts in RateRadar. You can turn on
            Meeting reminders and Fed shift alerts separately.
          </p>
          <p className="my-4 text-lg leading-relaxed text-ink-soft">
            Shift alerts need a fresh Fed estimate and an iOS background refresh.
            They can arrive late or be missed.
          </p>
          <p className="my-4 text-lg leading-relaxed text-ink-soft">
            For help with an alert or a chart, email{" "}
            <a
              href="mailto:levin.schwab@gmx.de"
              className="text-hold underline underline-offset-4 hover:text-ink"
            >
              levin.schwab@gmx.de
            </a>
            . Include the meeting date and what you expected to see. Leave out
            personal and financial details.
          </p>
        </section>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          Source code
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          RateRadar is developed openly at{" "}
          <a
            href="https://github.com/lawoflarge/rateradar"
            className="text-hold underline underline-offset-4 hover:text-ink"
          >
            github.com/lawoflarge/rateradar
          </a>
          . Feedback and bug reports welcome via GitHub issues.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          Not financial advice
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          RateRadar shows what the market is pricing. It doesn&apos;t predict
          what central banks will actually decide. Nothing here is a
          recommendation to trade, invest, or change your financial plans.
        </p>
      </article>
    </main>
  );
}
