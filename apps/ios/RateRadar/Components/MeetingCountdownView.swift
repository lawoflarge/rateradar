import SwiftUI

struct MeetingCountdownView: View {
    let meeting: Meeting

    var body: some View {
        TimelineView(.everyMinute) { context in
            if let release = meeting.release,
               let days = RateMath.daysUntil(meeting.meetingDate, now: context.date) {
                let day = days == 0 ? String(localized: "Today")
                    : days == 1 ? String(localized: "Tomorrow") : String(localized: "In \(days) days")
                Text(release > context.date
                     ? "\(day) · \(RateMath.berlinTime(release)) Berlin time"
                     : "Scheduled release time has passed")
                    .font(.rrMono(14))
            }
        }
    }
}

/// The same independent schedule powers both bank hubs, the dashboard and reminders.
struct DecisionList: View {
    @Environment(Router.self) private var router
    let meetings: [Meeting]

    var body: some View {
        VStack(spacing: 0) {
            if meetings.isEmpty {
                Text("No further dates in this edition of the calendar.")
                    .font(.rrSans(16))
                    .foregroundStyle(RR.inkSoft)
            }
            ForEach(meetings) { meeting in
                Button {
                    router.navigate(.meeting(meeting.id))
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 5) {
                            Text("\(meeting.bankCode.shortName) · \(RateMath.shortDateYear(meeting.meetingDate))")
                                .font(.rrSerif(23, weight: .medium))
                                .lineLimit(nil)
                                .fixedSize(horizontal: false, vertical: true)
                                .foregroundStyle(RR.ink)
                            MeetingCountdownView(meeting: meeting)
                                .lineLimit(nil)
                                .fixedSize(horizontal: false, vertical: true)
                                .foregroundStyle(RR.inkSoft)
                        }
                        Spacer(minLength: 8)
                        Image(systemName: "chevron.right").foregroundStyle(RR.cut)
                    }
                    .multilineTextAlignment(.leading)
                    .padding(.vertical, 16)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                RRRule(tone: .soft)
            }
        }
    }
}

/// Dated references remain useful offline. The current label expires with each decision.
struct PolicyReferenceView: View {
    let bank: BankCode
    let now: Date

    private var decisionURL: URL {
        bank == .fed
            ? URL(string: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a1.htm")!
            : URL(string: "https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261217~97b834c192.en.html")!
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionLabel(bank == .fed ? "Fed target range" : "ECB deposit facility rate")
            if let rate = RateMath.publishedRate(bank, at: now) {
                Text(bank == .fed ? String(localized: "4.00% to 4.25%") : RateDisplay.percent(rate, digits: 2))
                    .font(.rrSerif(32, weight: .medium))
                    .foregroundStyle(RR.ink)
            } else {
                Text("Current rate unavailable")
                    .font(.rrSans(17, weight: .medium))
            }
            Text(bank == .fed
                 ? "On December 9, 2026, the Fed set a 4.00% to 4.25% target range effective the next day."
                 : "The ECB announced an increase from 2.50% to 2.75% effective December 23, 2026.")
                .font(.rrSans(16))
                .foregroundStyle(RR.inkSoft)
            Link(bank == .fed ? "Fed statement · Dec 9, 2026 ↗" : "ECB decision · Dec 17, 2026 ↗",
                 destination: decisionURL)
                .font(.rrSans(14, weight: .medium))
                .foregroundStyle(RR.hold)
        }
    }
}

#Preview {
    VStack(alignment: .leading) {
        DecisionList(meetings: Array(DecisionCalendar.upcoming(.fed, at: Date()).prefix(2)))
        PolicyReferenceView(bank: .ecb, now: Date())
    }
    .environment(Router())
}
