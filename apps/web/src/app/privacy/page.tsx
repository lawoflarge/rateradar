import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy · RateRadar",
  description:
    "How RateRadar handles local alerts, website analytics and advertising, and where to manage your privacy settings.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    title: "Privacy Policy · RateRadar",
    description:
      "How RateRadar handles local alerts, website analytics and advertising, and where to manage your privacy settings.",
    type: "website",
  },
};

const LAST_UPDATED = "2026-12-18";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <header className="mb-10">
        <h1 className="font-serif text-5xl font-medium tracking-tight text-ink">
          Privacy Policy
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-ink-soft">
          RateRadar does not sell your personal data. The app uses Google
          AdMob. The website can show Google AdSense ads. This policy
          explains how alerts, advertising and website analytics work and
          how to manage your choices.
        </p>
        <p className="mt-3 text-sm text-ink-mute">Last updated: {LAST_UPDATED}</p>
      </header>

      <article>
        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">Recommendations for our other iOS apps</h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">In the iOS app’s About page, the app can fetch up to three recommendations for our other apps. The choices depend on the app you are using, App Store availability and iOS compatibility, not on your personal data or activity inside the app. App icons load from Apple’s image servers. Opening a recommendation takes you to the App Store with a campaign label identifying the source app and placement, never a person.</p>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">We count qualified views and successful opens in aggregate. Our service stores daily counts with the source app, recommended app, placement, configuration revision and optional presentation variant. It does not store an account, advertising identifier, device identifier, persistent visitor identifier or personal profile, and it does not receive the app’s private content. These counts cannot tell us who installed an app.</p>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">The recommendation service is hosted by Supabase. Network requests necessarily expose an IP address to the hosting provider for delivery and security; our aggregate counter does not store it. See <a href="https://supabase.com/privacy" rel="noopener noreferrer" target="_blank">Supabase’s privacy policy</a>. Apple processes icon requests and App Store visits under <a href="https://www.apple.com/legal/privacy/" rel="noopener noreferrer" target="_blank">Apple’s privacy policy</a>.</p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          1. Who runs RateRadar
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          RateRadar is operated by Levin Schwab, a sole proprietor based in
          Germany. You can reach the operator at{" "}
          <a
            className="text-ink underline decoration-amber underline-offset-4"
            href="mailto:levin.schwab@gmx.de"
          >
            levin.schwab@gmx.de
          </a>
          .
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          2. What we collect directly
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          There are no accounts, no sign-ups, no email forms, and no
          personal usage profiles. What we collect ourselves:
        </p>
        <ul className="my-4 list-disc space-y-2 pl-6 text-lg leading-relaxed text-ink-soft">
          <li>
            <strong className="text-ink">Alerts on iPhone and iPad.</strong>{" "}
            With permission, RateRadar schedules reminders on your device. If
            you enable rate-shift alerts, the app can fetch public Fed
            estimates in the background and compare them on your device.
            Earlier versions may register with Apple for remote notifications.
            RateRadar does not send a push token to our servers.
          </li>
          <li>
            <strong className="text-ink">Website analytics.</strong> We use{" "}
            <a href="https://vercel.com/docs/analytics/privacy-policy" className="text-hold underline underline-offset-4">
              Vercel Web Analytics
            </a>{" "}
            to count visits, page views and App Store link clicks. Each click
            event includes the page path and the link placement. App Store
            links can include a campaign code for Apple’s reporting. We do
            not send percentage calculator inputs to analytics.
          </li>
          <li>
            <strong className="text-ink">Standard request logs.</strong>{" "}
            Vercel hosts the website and processes standard HTTP request
            details, including IP address, user agent, path and time, to
            deliver pages, prevent abuse and monitor performance.
          </li>
        </ul>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          3. Advertising and consent
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          RateRadar is supported by advertising. The website can show
          Google AdSense ads. The app uses Google AdMob.
        </p>
        <ul className="my-4 list-disc space-y-2 pl-6 text-lg leading-relaxed text-ink-soft">
          <li>
            <strong className="text-ink">Cookies and identifiers.</strong>{" "}
            Google may set cookies and read device identifiers when it serves
            ads on this site, for the purposes of ad delivery, frequency
            capping, attribution, and ad personalization.
          </li>
          <li>
            <strong className="text-ink">Consent on the web.</strong>{" "}
            Where required, Google can display a consent form for ads and
            cookies. Your choices, browser settings and region affect which
            ads can appear.
          </li>
          <li>
            <strong className="text-ink">Other regions.</strong>{" "}
            You can manage ad personalization using the Google controls in
            section 6. Under some U.S. state privacy laws, including
            California’s CCPA/CPRA, using AdSense may count as sharing
            personal information for cross-context behavioral advertising.
          </li>
          <li>
            <strong className="text-ink">iPhone and iPad.</strong>{" "}
            Google AdMob may process IP addresses, device identifiers, app
            interactions and diagnostics to deliver and measure ads and
            prevent fraud. Google may infer an approximate location from an IP
            address. Access to the iOS advertising identifier (IDFA) requires
            your permission through App Tracking Transparency. Declining
            tracking does not disable all ads or data processing.
          </li>
        </ul>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          4. What we don&apos;t do
        </h2>
        <ul className="my-4 list-disc space-y-2 pl-6 text-lg leading-relaxed text-ink-soft">
          <li>We do not sell your personal data.</li>
          <li>We do not share data with data brokers.</li>
          <li>
            We do not combine RateRadar data with data from third-party apps,
            websites, or services for our own tracking purposes.
          </li>
          <li>
            We do not access the iOS Advertising Identifier (IDFA) without
            your explicit App Tracking Transparency consent.
          </li>
          <li>
            We do not request access to your GPS location, microphone,
            camera, contacts or health data.
          </li>
        </ul>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          5. Service providers
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          We use a small set of infrastructure and advertising providers to
          operate the service. Each only sees the minimum data needed to do
          their job.
        </p>
        <ul className="my-4 list-disc space-y-2 pl-6 text-lg leading-relaxed text-ink-soft">
          <li>
            <strong className="text-ink">Vercel</strong> hosts the website
            and serverless functions and processes the website analytics described above.
          </li>
          <li>
            <strong className="text-ink">Supabase</strong>{" "}
            hosts public meeting data, probability snapshots and the aggregate
            recommendation counters described above.
          </li>
          <li>
            <strong className="text-ink">Google LLC</strong> provides
            advertising via Google AdSense (web) and Google AdMob (iOS app),
            and consent management for the website and app. Google&apos;s use of data is governed by its{" "}
            <a
              className="text-ink underline decoration-amber underline-offset-4"
              href="https://policies.google.com/technologies/ads"
              rel="noopener noreferrer"
              target="_blank"
            >
              Advertising Privacy &amp; Terms
            </a>{" "}
            and its{" "}
            <a
              className="text-ink underline decoration-amber underline-offset-4"
              href="https://policies.google.com/privacy"
              rel="noopener noreferrer"
              target="_blank"
            >
              Privacy Policy
            </a>
            .
          </li>
        </ul>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          6. Your rights and controls
        </h2>
        <ul className="my-4 list-disc space-y-2 pl-6 text-lg leading-relaxed text-ink-soft">
          <li>
            <strong className="text-ink">Ad consent.</strong>{" "}
            In the app, open About and choose Ad privacy options when
            available. Change tracking permissions in iOS Settings under
            Privacy &amp; Security. On the website, use the consent controls
            when shown or manage site data in your browser.
          </li>
          <li>
            <strong className="text-ink">Google personalization
            controls.</strong> You can opt out of ad personalization across
            Google services at{" "}
            <a
              className="text-ink underline decoration-amber underline-offset-4"
              href="https://adssettings.google.com"
              rel="noopener noreferrer"
              target="_blank"
            >
              adssettings.google.com
            </a>
            .
          </li>
          <li>
            <strong className="text-ink">Notifications.</strong>{" "}
            Use Alerts in RateRadar to change reminder and rate-shift
            settings. You can turn off notifications for RateRadar at any time
            in iOS Settings.
          </li>
          <li>
            <strong className="text-ink">Other requests.</strong> For data
            access, deletion, or any other privacy request, email{" "}
            <a
              className="text-ink underline decoration-amber underline-offset-4"
              href="mailto:levin.schwab@gmx.de"
            >
              levin.schwab@gmx.de
            </a>{" "}
            and we will respond within 30 days.
          </li>
        </ul>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          7. Children
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          RateRadar is not directed at children under 13 and we do not
          knowingly collect data from children.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          8. Changes to this policy
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          If we materially change how we handle data, we will update the date
          at the top of this page and, where required by law, give notice in
          the app. The current version is always the canonical one.
        </p>

        <h2 className="mt-12 mb-4 font-serif text-2xl font-medium text-ink">
          9. Contact
        </h2>
        <p className="my-4 text-lg leading-relaxed text-ink-soft">
          Email{" "}
          <a
            className="text-ink underline decoration-amber underline-offset-4"
            href="mailto:levin.schwab@gmx.de"
          >
            levin.schwab@gmx.de
          </a>{" "}
          for any privacy question.
        </p>
      </article>
    </main>
  );
}
