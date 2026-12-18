import SwiftUI

/// Full text port of apps/web/src/app/privacy/page.tsx (mobile rendering).
/// Static editorial page: serif H1/H2s, lg body copy, ink links underlined
/// in amber on the web (mailto / external policy links).
struct PrivacyView: View {
    private static let lastUpdated = "2026-12-18"

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                header
                article
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.vertical, 64)
        }
        .background(RR.cream)
    }

    // MARK: - Header (mb-10; h1 text-5xl serif medium tracking-tight,
    // p mt-6 lg ink-soft, p mt-3 sm ink-mute)

    private var header: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Privacy Policy")
                .font(.rrSerif(48, weight: .medium))
                .tracking(-0.5)
                .foregroundStyle(RR.ink)
            Text("RateRadar does not sell your personal data. The app uses Google AdMob. The website can show Google AdSense ads. This policy explains how alerts, advertising and website analytics work and how to manage your choices.")
                .font(.rrSans(18))
                .lineSpacing(7)
                .foregroundStyle(RR.inkSoft)
                .padding(.top, 24)
            Text("Last updated: \(Self.lastUpdated)")
                .font(.rrSans(14))
                .foregroundStyle(RR.inkMute)
                .padding(.top, 12)
        }
    }

    private var article: some View {
        VStack(alignment: .leading, spacing: 0) {
            section1
            section2
            recommendations
            section3
            section4
            section5
            section6
            section7
            section8
            section9
        }
    }

    // MARK: - Sections

    private var recommendations: some View {
        Group {
            h2("Recommendations for our other apps")
            paragraph(plain("In About, the app can fetch up to three recommendations for our other apps. The choices depend on the app you are using, App Store availability and iOS compatibility, not on your personal data or activity inside the app. App icons load from Apple’s image servers. Opening a recommendation takes you to the App Store with a campaign label identifying the source app and placement, never a person."))
            paragraph(plain("We count qualified views and successful opens in aggregate. Our service stores daily counts with the source app, recommended app, placement, configuration revision and optional presentation variant. It does not store an account, advertising identifier, device identifier, persistent visitor identifier or personal profile, and it does not receive the app’s private content. These counts cannot tell us who installed an app."))
            paragraph(plain("The recommendation service is hosted by Supabase. Network requests necessarily expose an IP address to the hosting provider for delivery and security; our aggregate counter does not store it. See Supabase’s privacy policy. Apple processes icon requests and App Store visits under Apple’s privacy policy."))
        }
    }

    private var section1: some View {
        Group {
            h2("1. Who runs RateRadar")
            paragraph(plain("RateRadar is operated by Levin Schwab, a sole proprietor based in Germany. You can reach the operator at ") + inkLink("levin.schwab@gmx.de", "mailto:levin.schwab@gmx.de") + plain("."))
        }
    }

    private var section2: some View {
        Group {
            h2("2. What we collect directly")
            paragraph(plain("There are no accounts, no sign-ups, no email forms, and no personal usage profiles. What we collect ourselves:"))
            bulletList([
                strong("Alerts on iPhone and iPad.") + plain(" With permission, RateRadar schedules reminders on your device. If you enable rate-shift alerts, the app can fetch public Fed estimates in the background and compare them on your device. Earlier versions may register with Apple for remote notifications. RateRadar does not send a push token to our servers."),
                strong("Website analytics.") + plain(" We use Vercel Web Analytics to count page views, visits and App Store link clicks. Click events include the page path and link placement. App Store links can include a campaign code for Apple’s reporting. We do not send percentage calculator inputs to analytics."),
                strong("Standard request logs.") + plain(" Vercel hosts the website and processes standard HTTP request details, including IP address, user agent, path and time, to deliver pages, prevent abuse and monitor performance."),
            ])
        }
    }

    private var section3: some View {
        Group {
            h2("3. Advertising and consent")
            paragraph(plain("RateRadar is supported by advertising. The website can show Google AdSense ads. The app uses Google AdMob."))
            bulletList([
                strong("Cookies and identifiers.") + plain(" Google may set cookies and read device identifiers when it serves ads on this site, for the purposes of ad delivery, frequency capping, attribution, and ad personalization."),
                strong("Consent on the web.") + plain(" Where required, Google can display a consent form for ads and cookies. Your choices, browser settings and region affect which ads can appear."),
                strong("Other regions.") + plain(" You can manage ad personalization using the Google controls in section 6. Under some U.S. state privacy laws, including California’s CCPA/CPRA, using AdSense may count as sharing personal information for cross-context behavioral advertising."),
                strong("iPhone and iPad.") + plain(" Google AdMob may process IP addresses, device identifiers, app interactions and diagnostics to deliver and measure ads and prevent fraud. Google may infer an approximate location from an IP address. Access to the iOS advertising identifier (IDFA) requires your permission through App Tracking Transparency. Declining tracking does not disable all ads or data processing."),
            ])
        }
    }

    private var section4: some View {
        Group {
            h2("4. What we don't do")
            bulletList([
                plain("We do not sell your personal data."),
                plain("We do not share data with data brokers."),
                plain("We do not combine RateRadar data with data from third-party apps, websites, or services for our own tracking purposes."),
                plain("We do not access the iOS Advertising Identifier (IDFA) without your explicit App Tracking Transparency consent."),
                plain("We do not request access to your GPS location, microphone, camera, contacts or health data."),
            ])
        }
    }

    private var section5: some View {
        Group {
            h2("5. Service providers")
            paragraph(plain("We use a small set of infrastructure and advertising providers to operate the service. Each only sees the minimum data needed to do their job."))
            bulletList([
                strong("Vercel") + plain(" hosts the website and serverless functions. It processes website analytics and standard request logs."),
                strong("Supabase") + plain(" hosts public meeting data, probability snapshots and the aggregate recommendation counters described above."),
                strong("Google LLC") + plain(" provides advertising via Google AdSense (web) and Google AdMob (iOS app), and consent management for the website and app. Google's use of data is governed by its ") + inkLink("Advertising Privacy & Terms", "https://policies.google.com/technologies/ads") + plain(" and its ") + inkLink("Privacy Policy", "https://policies.google.com/privacy") + plain("."),
            ])
        }
    }

    private var section6: some View {
        Group {
            h2("6. Your rights and controls")
            bulletList([
                strong("Ad consent.") + plain(" In the app, open About and choose Ad privacy options when available. Change tracking permissions in iOS Settings under Privacy & Security. On the website, use the consent controls when shown or manage site data in your browser."),
                strong("Google personalization controls.") + plain(" You can opt out of ad personalization across Google services at ") + inkLink("adssettings.google.com", "https://adssettings.google.com") + plain("."),
                strong("Notifications.") + plain(" Use Alerts in RateRadar to change reminder and rate-shift settings. You can turn off notifications for RateRadar at any time in iOS Settings."),
                strong("Other requests.") + plain(" For data access, deletion, or any other privacy request, email ") + inkLink("levin.schwab@gmx.de", "mailto:levin.schwab@gmx.de") + plain(" and we will respond within 30 days."),
            ])
        }
    }

    private var section7: some View {
        Group {
            h2("7. Children")
            paragraph(plain("RateRadar is not directed at children under 13 and we do not knowingly collect data from children."))
        }
    }

    private var section8: some View {
        Group {
            h2("8. Changes to this policy")
            paragraph(plain("If we materially change how we handle data, we will update the date at the top of this page and, where required by law, give notice in the app. The current version is always the canonical one."))
        }
    }

    private var section9: some View {
        Group {
            h2("9. Contact")
            paragraph(plain("Email ") + inkLink("levin.schwab@gmx.de", "mailto:levin.schwab@gmx.de") + plain(" for any privacy question."))
                .padding(.bottom, 16)
        }
    }

    // MARK: - Block helpers (web: h2 mt-12 mb-4 serif 2xl; p/ul my-4 lg leading-relaxed;
    // adjacent vertical margins collapse, so blocks carry only their collapsed TOP gap)

    private func h2(_ text: String) -> some View {
        Text(text)
            .font(.rrSerif(24, weight: .medium))
            .foregroundStyle(RR.ink)
            .padding(.top, 48)
    }

    private func paragraph(_ content: AttributedString) -> some View {
        Text(content)
            .font(.rrSans(18))
            .lineSpacing(7)
            .foregroundStyle(RR.inkSoft)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 16)
    }

    /// list-disc space-y-2 pl-6 → bullet gutter 24pt, 8pt item spacing.
    private func bulletList(_ items: [AttributedString]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                HStack(alignment: .top, spacing: 0) {
                    Text("•")
                        .font(.rrSans(18))
                        .foregroundStyle(RR.inkSoft)
                        .frame(width: 24, alignment: .center)
                    Text(item)
                        .font(.rrSans(18))
                        .lineSpacing(7)
                        .foregroundStyle(RR.inkSoft)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
        .padding(.top, 16)
    }

    // MARK: - Inline-run helpers

    private func plain(_ s: String) -> AttributedString {
        AttributedString(s)
    }

    private func strong(_ s: String) -> AttributedString {
        var a = AttributedString(s)
        a.font = .rrSans(18, weight: .semibold)
        a.foregroundColor = RR.ink
        return a
    }

    /// Web: text-ink underline decoration-amber underline-offset-4.
    /// SwiftUI AttributedString underline follows the run's foreground color,
    /// so the underline renders ink (amber decoration not expressible per-run).
    private func inkLink(_ s: String, _ url: String) -> AttributedString {
        var a = AttributedString(s)
        a.foregroundColor = RR.ink
        a.underlineStyle = .single
        a.link = URL(string: url)
        return a
    }
}

#Preview {
    PrivacyView()
}
