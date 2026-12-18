import SwiftUI

struct FedHubView: View {
    @Environment(AppDataStore.self) private var store
    @Environment(Router.self) private var router

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                SectionLabel("Federal Reserve · FOMC")
                Text("Fed decisions")
                    .font(.rrSerif(44, weight: .medium))
                    .foregroundStyle(RR.ink)
                PolicyReferenceView(bank: .fed, now: store.now)
                RRRule()
                if let first = store.fed.first {
                    MethodologyBadgeView()
                    ProbabilityTableView(snapshot: first)
                } else {
                    Text("No current market estimate is available. You can still check scheduled decisions and earlier Fed charts.")
                        .font(.rrSans(16))
                        .foregroundStyle(RR.inkSoft)
                }

                SectionLabel("Upcoming rate decisions")
                DecisionList(meetings: DecisionCalendar.upcoming(.fed, at: store.now))
                Link("Federal Reserve calendar ↗",
                     destination: URL(string: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm")!)
                    .font(.rrSans(15))
                    .foregroundStyle(RR.cut)

                if let last = DecisionCalendar.previousFed(at: store.now) {
                    SectionLabel("Previous decision")
                    Button {
                        router.navigate(.meeting(last.id))
                    } label: {
                        Text("Fed history · \(RateMath.shortDateYear(last.meetingDate)) →")
                            .font(.rrSans(16, weight: .medium))
                            .foregroundStyle(RR.cut)
                    }
                }
            }
            .padding(.horizontal, 24)
            .padding(.vertical, 40)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background(RR.cream)
        .refreshable { await store.loadAll() }
    }
}

#Preview {
    FedHubView()
        .environment(Router())
        .environment(AppDataStore())
}
