import SwiftUI

/// Broker information only. No account-opening or affiliate links.
struct BrokersView: View {

    private struct Broker {
        let slug: String
        let name: String
        let tagline: LocalizedStringKey
        let markets: [String]
        let notes: LocalizedStringKey
    }

    private static let brokers: [Broker] = [
        Broker(
            slug: "interactive-brokers",
            name: "Interactive Brokers",
            tagline: "Markets include Fed Funds futures and US Treasury securities.",
            markets: [String(localized: "US"), String(localized: "EU"), String(localized: "UK"), String(localized: "Global")],
            notes: "Futures may require trading permissions and margin."
        ),
        Broker(
            slug: "trading212",
            name: "Trading 212",
            tagline: "Stocks and exchange-traded funds (ETFs).",
            markets: [String(localized: "EU"), String(localized: "UK")],
            notes: "Bond ETFs can lose value when interest rates rise."
        ),
        Broker(
            slug: "etoro",
            name: "eToro",
            tagline: "Social trading and contracts for difference (CFDs) on currency pairs.",
            markets: [String(localized: "EU"), String(localized: "UK"), String(localized: "Global")],
            notes: "Leverage magnifies both gains and losses."
        ),
        Broker(
            slug: "plus500",
            name: "Plus500",
            tagline: "CFDs on bond futures and currency pairs.",
            markets: [String(localized: "EU"), String(localized: "UK"), String(localized: "Global")],
            notes: "CFDs are high-risk products. Availability varies by region."
        ),
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                header

                noticeBand

                RRRule()

                ForEach(Array(Self.brokers.enumerated()), id: \.element.slug) { index, broker in
                    brokerArticle(broker, isLast: index == Self.brokers.count - 1)
                }

                RRRule()

                footer
            }
            .padding(.horizontal, 24)
            .padding(.vertical, 64)
        }
        .background(RR.cream)
    }

    // MARK: - Header (mb-10)

    private var header: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Broker directory")
                .font(.rrSerif(48, weight: .medium))
                .tracking(-0.5)
                .foregroundStyle(RR.ink)

            Text("These examples show how interest rates can affect different products. Services, fees and eligibility vary by country.")
                .font(.rrSans(18))
                .lineSpacing(7) // leading-relaxed
                .foregroundStyle(RR.inkSoft)
                .padding(.top, 24)
        }
        .padding(.bottom, 40)
    }

    // MARK: - Risk notice band (border-y cut/40, bg cut/10)

    private var noticeBand: some View {
        Text("**Trading involves risk.** Check the broker’s authorization in your country and read its risk disclosures before investing.")
            .font(.rrSans(14))
            .foregroundStyle(RR.inkSoft)
            .lineSpacing(3)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 20)
            .padding(.vertical, 16)
            .background(RR.cut.opacity(0.10))
            .overlay(alignment: .top) {
                Rectangle().fill(RR.cut.opacity(0.4)).frame(height: 1)
            }
            .overlay(alignment: .bottom) {
                Rectangle().fill(RR.cut.opacity(0.4)).frame(height: 1)
            }
            .padding(.bottom, 40)
    }

    // MARK: - Broker article (py-8)

    private func brokerArticle(_ broker: Broker, isLast: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            // flex flex-wrap items-baseline justify-between gap-3
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    brokerName(broker.name)
                    Spacer(minLength: 12)
                    marketChips(broker.markets)
                }
                VStack(alignment: .leading, spacing: 12) {
                    brokerName(broker.name)
                    marketChips(broker.markets)
                }
            }

            Text(broker.tagline)
                .font(.rrSans(18))
                .lineSpacing(7) // leading-relaxed
                .foregroundStyle(RR.inkSoft)
                .padding(.top, 8)

            Text(broker.notes)
                .font(.rrSans(14))
                .foregroundStyle(RR.inkMute)
                .padding(.top, 8)

            if !isLast {
                RRRule(tone: .soft)
                    .padding(.top, 32)
            }
        }
        .padding(.vertical, 32)
    }

    private func brokerName(_ name: String) -> some View {
        Text(name)
            .font(.rrSerif(20, weight: .medium))
            .foregroundStyle(RR.ink)
    }

    private func marketChips(_ markets: [String]) -> some View {
        WrappingHStack(spacing: 4) {
            ForEach(markets, id: \.self) { market in
                Text(market)
                    .font(.rrMono(10))
                    .textCase(.uppercase)
                    .tracking(0.5) // tracking-wider
                    .foregroundStyle(RR.inkMute)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 2)
                    .overlay(
                        Rectangle().stroke(RR.ink.opacity(0.15), lineWidth: 1)
                    )
            }
        }
    }

    // MARK: - Disclaimer footer (mt-10 pt-8)

    private var footer: some View {
        Text("This directory is for information only. RateRadar does not recommend any broker or provide financial advice.")
            .font(.rrSans(14))
            .lineSpacing(3)
            .foregroundStyle(RR.inkMute)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 72)
    }
}

#Preview {
    BrokersView()
        .environment(Router())
        .environment(AppDataStore())
}
