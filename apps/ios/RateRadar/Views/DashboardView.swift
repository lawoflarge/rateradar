import SwiftUI

struct DashboardView: View {
    @Environment(AppDataStore.self) private var store

    private var nextDecisions: [Meeting] {
        BankCode.allCases.compactMap { DecisionCalendar.upcoming($0, at: store.now).first }
            .sorted { ($0.release ?? .distantFuture) < ($1.release ?? .distantFuture) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text("Rate decisions")
                    .font(.rrSerif(36, weight: .medium))
                    .tracking(-0.7)
                    .foregroundStyle(RR.ink)
                    .accessibilityAddTraits(.isHeader)
                let schedule = nextDecisions
                if let next = schedule.first {
                    VStack(alignment: .leading, spacing: 4) {
                        NextDecisionView(meeting: next)
                        if schedule.count > 1 {
                            DecisionList(meetings: Array(schedule.dropFirst()))
                        }
                    }
                } else {
                    DecisionList(meetings: [])
                }

                if let first = store.fed.first, let top = first.topOutcome, let anchor = first.anchor {
                    SectionLabel("Fed estimate · \(RateMath.shortDateYear(first.meeting.meetingDate))")
                    Text("\(RateDisplay.outcome(top.label)) · \(RateDisplay.probability(top.probability))")
                        .font(.rrSerif(32, weight: .medium))
                        .foregroundStyle(RR.ink)
                    MethodologyBadgeView()
                    MostLikelyPathView(snapshots: store.fed, label: "Fed · expected change")
                    ImpliedRateCurveView(snapshots: store.fed, startingRate: anchor, bankLabel: BankCode.fed.displayName)
                    RRRule()
                    SectionLabel("Per-meeting probabilities · Fed")
                    ForEach(Array(store.fed.prefix(3))) { row in
                        ProbabilityTableView(snapshot: row)
                    }
                } else {
                    PolicyReferenceView(bank: .fed, now: store.now)
                    RRRule(tone: .soft)
                    PolicyReferenceView(bank: .ecb, now: store.now)
                    RRRule(tone: .soft)
                    if store.isLoading {
                        ProgressView("Checking Fed estimates…")
                    } else {
                        Text("Fed estimates are unavailable. Pull down to retry.")
                            .font(.rrSans(16))
                            .foregroundStyle(RR.inkSoft)
                    }
                    MethodologyBadgeView()
                }
                footer
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.vertical, 26)
        }
        .background(RR.cream)
        .refreshable { await store.loadAll() }
    }

    // MARK: Footer

    private var footer: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Fed estimates use federal funds futures when available. RateRadar publishes the ECB calendar and policy decisions. For information only.")
                .font(.rrSans(14))
                .foregroundStyle(RR.inkMute)

            HStack(spacing: 3) {
                Text("Built by")
                    .foregroundStyle(RR.inkMute)
                Link("lawoflarge", destination: URL(string: "https://github.com/lawoflarge")!)
                    .foregroundStyle(RR.cut)
            }
            .font(.rrSans(12))
            .padding(.top, 12)
        }
        .padding(.top, 24)
    }
}

/// A calendar date, independent of forecast availability.
private struct NextDecisionView: View {
    @Environment(Router.self) private var router
    @Environment(\.dynamicTypeSize) private var textSize
    let meeting: Meeting

    var body: some View {
        Button {
            router.navigate(.meeting(meeting.id))
        } label: {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 12) {
                    Text(meeting.bankCode.displayName)
                        .font(.rrSans(16, weight: .semibold))
                    Spacer(minLength: 0)
                    Image(systemName: "arrow.up.right")
                        .font(.system(size: 18, weight: .semibold))
                        .accessibilityHidden(true)
                }
                .foregroundStyle(RR.cutSoft)
                Text(RateMath.shortDateYear(meeting.meetingDate))
                    .font(.rrSerif(36, weight: .medium))
                    .tracking(-0.8)
                    .padding(.top, 14)
                MeetingCountdownView(meeting: meeting)
            }
            .multilineTextAlignment(.leading)
            .foregroundStyle(RR.cream)
            .padding(22)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                ZStack {
                    Color(hex: 0x183D36)
                    if !textSize.isAccessibilitySize {
                        Canvas { context, size in
                            let center = CGPoint(x: size.width * 0.86, y: size.height * 0.61)
                            for radius in stride(from: CGFloat(18), through: 198, by: 18) {
                                let rect = CGRect(x: center.x - radius, y: center.y - radius,
                                                  width: radius * 2, height: radius * 2)
                                context.stroke(Path(ellipseIn: rect), with: .color(RR.cream.opacity(0.22)),
                                               lineWidth: 0.8)
                            }
                            let endpoint = CGPoint(x: center.x - 26, y: center.y - 44)
                            var needle = Path()
                            needle.move(to: center)
                            needle.addLine(to: endpoint)
                            context.stroke(needle, with: .color(RR.cutSoft), lineWidth: 2)
                            context.fill(Path(ellipseIn: CGRect(x: endpoint.x - 4, y: endpoint.y - 4,
                                                               width: 8, height: 8)), with: .color(RR.cutSoft))
                        }
                        .mask(LinearGradient(colors: [.clear, .clear, .white],
                                             startPoint: .leading, endPoint: .trailing))
                        .accessibilityHidden(true)
                    }
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("rr-next-decision")
    }
}

#Preview {
    DashboardView()
        .environment(AppDataStore())
        .environment(Router())
}
