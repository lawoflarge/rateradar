import SwiftUI
import CrossPromotionUI
import StoreReviewSupport

/// Full text port of apps/web/src/app/about/page.tsx (mobile rendering).
/// Static editorial page: serif H1/H2s, lg body copy, amber inline links
/// (internal → router, external → system browser).
struct AboutView: View {
    @State private var promotions = AppPromotions.makeStore()

    @Environment(Router.self) private var router

    var body: some View {
        PromotionViewport { viewport in
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                header
                intro
                honest
                free
                if let promotions {
                    AppPromotionSection(store: promotions, viewport: viewport)
                }

                sourceCode
                notAdvice
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.vertical, 64)
        }
        }
        .promotionLifecycle(promotions)
        .background(RR.cream)
        .environment(\.openURL, OpenURLAction { url in
            if url.scheme == "rateradar" {
                switch url.host {
                case "methodology": router.navigate(.methodology)
                case "brokers": router.navigate(.brokers)
                default: break
                }
                return .handled
            }
            return .systemAction
        })
    }

    // MARK: - Header (mb-10; h1 text-5xl serif medium tracking-tight, p mt-6 lg ink-soft)

    private var header: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("About RateRadar")
                .font(.rrSerif(48, weight: .medium))
                .tracking(-0.5)
                .foregroundStyle(RR.ink)
            Text("Follow Fed and ECB decision dates in Berlin time.")
                .font(.rrSans(18))
                .lineSpacing(7)
                .foregroundStyle(RR.inkSoft)
                .padding(.top, 24)
        }
    }

    // MARK: - Sections

    private var intro: some View {
        Group {
            paragraph("Use the calendar to see when the next decision is due, even offline.")
                .padding(.top, 24)
            bulletList([
                "**Fed estimates** show how futures prices translate to possible rate changes when current data is available.",
                "**ECB decisions** show the published dates and the deposit facility rate when available. RateRadar does not estimate ECB probabilities.",
                "**History** shows up to 60 days of available Fed estimates.",
                "**Optional alerts** can remind you of either bank’s decisions and flag shifts in Fed estimates.",
            ])
        }
    }

    private var honest: some View {
        Group {
            h2("Where the numbers come from")
            paragraph("Decision dates come from the central banks. Fed estimates depend on market prices. Read the [methodology](rateradar://methodology) for the calculation and its limits.")
        }
    }

    private var free: some View {
        Group {
            h2("How we stay free")
            paragraph("Google AdMob ads help keep RateRadar free. Alerts, CSV export and Fed scenarios are included. The [broker directory](rateradar://brokers) is for information only.")
            if !Config.offlinePreview, AdsManager.shared.privacyOptionsRequired {
                Button("Ad privacy options") {
                    AdsManager.shared.presentPrivacyOptions()
                }
                .disabled(AdsManager.shared.checkingConsent)
                .buttonStyle(.plain)
                .font(.rrSans(18))
                .foregroundStyle(RR.cut)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.top, 16)
                if AdsManager.shared.privacyOptionsFailed {
                    paragraph("Privacy options couldn’t load. Try again.")
                }
            }
        }
    }

    private var sourceCode: some View {
        Group {
            h2("Source code")
            paragraph("RateRadar is developed openly at [github.com/lawoflarge/rateradar](https://github.com/lawoflarge/rateradar). Feedback and bug reports welcome via GitHub issues.")
            if let url = writeReviewURL(appID: 6768628917) {
                let title = String(localized: "writeReview", defaultValue: "Write an App Store review", table: "Promotions")
                Link(title, destination: url)
                    .font(.rrSans(18))
                    .foregroundStyle(RR.cutDeep)
                    .frame(minHeight: 44)
                    .padding(.top, 8)
            }
        }
    }

    private var notAdvice: some View {
        Group {
            h2("Not financial advice")
            paragraph("RateRadar shows what the market is pricing. It doesn't predict what central banks will actually decide. Nothing here is a recommendation to trade, invest, or change your financial plans.")
                .padding(.bottom, 16)
        }
    }

    // MARK: - Block helpers (web: h2 mt-12 mb-4 serif 2xl; p/ul my-4 lg leading-relaxed;
    // adjacent vertical margins collapse, so blocks carry only their collapsed TOP gap)

    private func h2(_ text: LocalizedStringKey) -> some View {
        Text(text)
            .font(.rrSerif(24, weight: .medium))
            .foregroundStyle(RR.ink)
            .padding(.top, 48)
    }

    private func paragraph(_ content: LocalizedStringResource) -> some View {
        Text(AttributedString.article(content))
            .font(.rrSans(18))
            .lineSpacing(7)
            .foregroundStyle(RR.inkSoft)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 16)
    }

    /// list-disc space-y-2 pl-6 → bullet gutter 24pt, 8pt item spacing.
    private func bulletList(_ items: [LocalizedStringResource]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                HStack(alignment: .top, spacing: 0) {
                    Text("•")
                        .font(.rrSans(18))
                        .foregroundStyle(RR.inkSoft)
                        .frame(width: 24, alignment: .center)
                    Text(AttributedString.article(item))
                        .font(.rrSans(18))
                        .lineSpacing(7)
                        .foregroundStyle(RR.inkSoft)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
        .padding(.top, 16)
    }
}

#Preview {
    AboutView()
        .environment(Router())
}
