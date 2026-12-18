import SwiftUI

struct ECBHubView: View {
    @Environment(AppDataStore.self) private var store

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                SectionLabel("European Central Bank")
                Text("ECB decisions")
                    .font(.rrSerif(44, weight: .medium))
                    .foregroundStyle(RR.ink)
                PolicyReferenceView(bank: .ecb, now: store.now)
                Text("The calendar lists monetary policy decisions. RateRadar has no verified ECB forward curve to estimate odds.")
                    .font(.rrSans(16))
                    .foregroundStyle(RR.inkSoft)
                RRRule()
                SectionLabel("Upcoming rate decisions")
                DecisionList(meetings: DecisionCalendar.upcoming(.ecb, at: store.now))
                Link("Governing Council calendar ↗",
                     destination: URL(string: "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html")!)
                    .font(.rrSans(15))
                    .foregroundStyle(RR.cut)
            }
            .padding(.horizontal, 24)
            .padding(.vertical, 40)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background(RR.cream)
    }
}

#Preview {
    ECBHubView()
        .environment(AppDataStore())
        .environment(Router())
}
