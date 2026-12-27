import SwiftUI

/// The ECB has no market-implied series. An empty set cannot represent a zero move.
struct CompareView: View {
    @Environment(AppDataStore.self) private var store

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                SectionLabel("Policy decisions")
                Text("Fed vs ECB")
                    .font(.rrSerif(48, weight: .medium))
                    .tracking(-0.5)
                    .foregroundStyle(RR.ink)
                Text("Compare the Fed’s target range with the ECB’s deposit facility rate. The dates below show when each bank plans to announce its next decision.")
                    .font(.rrSans(17))
                    .foregroundStyle(RR.inkSoft)
                ForEach(BankCode.allCases, id: \.self) { bank in
                    RRRule()
                    PolicyReferenceView(bank: bank, now: store.now)
                    DecisionList(meetings: Array(DecisionCalendar.upcoming(bank, at: store.now).prefix(1)))
                }
                if let anchor = store.fed.first?.anchor {
                    SectionLabel("Fed · market estimates")
                    MethodologyBadgeView()
                    MostLikelyPathView(snapshots: store.fed, label: "Expected Fed change")
                    ImpliedRateCurveView(snapshots: store.fed, startingRate: anchor, bankLabel: BankCode.fed.displayName)
                }
                Text("A comparison of forecast paths needs a forward curve for both banks. ECB estimates are unavailable.")
                    .font(.rrSans(14))
                    .foregroundStyle(RR.inkSoft)
            }
            .padding(.horizontal, 24)
            .padding(.vertical, 40)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background(RR.cream)
    }
}

#Preview {
    CompareView()
        .environment(AppDataStore())
        .environment(Router())
}
