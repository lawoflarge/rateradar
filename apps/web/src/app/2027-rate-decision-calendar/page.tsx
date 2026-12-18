import type { Metadata } from "next";
import Link from "next/link";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { SectionLabel } from "@/components/SectionLabel";
import { decisions2027 } from "@/lib/decision-calendar";
import { DASHBOARD_TIME_ZONE, ECB_CALENDAR_URL, FED_CALENDAR_URL } from "@/lib/policy-rates";

const title = "2027 Fed and ECB rate decision calendar";
const description = "All seven FOMC and eight ECB monetary policy decision dates for 2027. Check Berlin release times or download one free iCalendar file.";
const path = "/2027-rate-decision-calendar";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: path },
  openGraph: { title, description, url: path, type: "website" },
};

const dateLabel = new Intl.DateTimeFormat("en-US", {
  weekday: "short", month: "short", day: "numeric", timeZone: DASHBOARD_TIME_ZONE,
});

export default function CalendarPage() {
  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:px-6 sm:py-16">
      <header className="border-b border-ink pb-10">
        <SectionLabel>Federal Reserve · European Central Bank</SectionLabel>
        <h1 className="mt-4 max-w-3xl font-serif text-4xl font-medium leading-tight tracking-tight sm:text-6xl">
          2027 Fed and ECB <span className="italic text-hold">rate decisions</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
          The Fed plans seven rate decisions in 2027. The ECB plans eight.
          Save all 15 announcement times in one calendar file.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <a className="inline-flex min-h-12 items-center rounded-md bg-hold px-5 py-3 font-medium text-cream hover:underline"
            href="/fed-ecb-decisions-2027.ics" download>
            Download calendar (.ics) ↓
          </a>
          <a className="py-2 text-hold underline underline-offset-4" href="#dates">See all dates</a>
        </div>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-soft">
          One-time import. Your calendar shows local times. No built-in alarms or automatic updates.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-l-2 border-cut pl-4">
          <p className="max-w-xs text-sm leading-relaxed">
            Want a reminder? Get alerts on iPhone the evening before and the morning of each decision.
          </p>
          <AppStoreBadge slug="calendar-reminders" priority />
        </div>
      </header>

      <div className="grid items-start gap-12 pt-9 lg:grid-cols-[1.55fr_1fr]">
        <section id="dates" className="scroll-mt-24" aria-labelledby="dates-heading">
          <h2 id="dates-heading" className="font-serif text-3xl font-medium">Decision days</h2>
          <p className="mt-2 mb-6 leading-relaxed text-ink-soft">
            Times below are in Berlin. Select a date for the meeting details.
          </p>
          <ol className="divide-y divide-ink/15 border-y border-ink/25">
            {decisions2027.map((event) => (
              <li key={event.id}>
                <Link
                  href={`/meeting/${event.id}`}
                  prefetch={false}
                  className="group grid grid-cols-[auto_1fr_auto] items-center gap-x-3 py-4 sm:gap-x-5"
                >
                  <span className={`min-w-11 rounded-sm py-1 text-center font-mono text-xs font-medium ${event.bank === "FED" ? "bg-hold text-cream" : "bg-cut-soft text-ink"}`}>
                    {event.bank === "FED" ? "Fed" : "ECB"}
                  </span>
                  <span className="font-serif text-lg group-hover:underline sm:text-2xl">
                    {dateLabel.format(new Date(event.at))}
                  </span>
                  <time dateTime={event.at} className="font-mono text-sm sm:text-base">
                    {event.berlin.slice(0, 5)}<span className="sr-only"> Berlin time</span>
                  </time>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <aside className="space-y-8 leading-relaxed text-ink-soft">
          <section className="border-l-2 border-cut pl-5">
            <h2 className="font-serif text-2xl font-medium text-ink">Why does March start earlier?</h2>
            <p className="mt-3">
              The Fed normally announces at 2 p.m. in New York. On March 17 the
              US has already moved its clocks forward and Germany hasn’t. In
              Berlin that puts the announcement at 19:00, one hour earlier than usual.
              ECB decisions are scheduled for 14:15 Berlin time.
            </p>
          </section>
          <section>
            <h2 className="font-serif text-2xl font-medium text-ink">What happened to October?</h2>
            <p className="mt-3">
              The Fed’s October 26–27 meeting focuses on strategy. Its revised
              schedule lists no rate decision for that meeting. November 17 is
              the final scheduled decision of the year.
            </p>
          </section>
          <section>
            <h2 className="font-serif text-2xl font-medium text-ink">Get reminders on iPhone</h2>
            <p className="mt-3 mb-4">
              In RateRadar, choose reminders for the evening before and the
              morning of a decision. Notifications are optional. The app is free with ads.
            </p>
            <AppStoreBadge slug="decision-calendar-2027" />
          </section>
          <section className="border-t border-ink/15 pt-5 text-sm">
            <h2 className="font-semibold text-ink">Check the official schedules</h2>
            <p className="mt-2">
              Dates are tentative. This edition uses the{" "}
              <a className="text-hold underline" href={FED_CALENDAR_URL}>revised FOMC schedule</a>
              {" "}and the{" "}
              <a className="text-hold underline" href={ECB_CALENDAR_URL}>Governing Council calendar</a>
              {" "}checked on December 18, 2026.
            </p>
          </section>
        </aside>
      </div>
    </main>
  );
}
