import SwiftUI

struct ScenariosView: View {
    @Environment(AppDataStore.self) private var store

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                SectionLabel("Scenarios")
                Text("Conditional Fed rate paths")
                    .font(.rrSans(24, weight: .semibold))
                    .tracking(-0.5)
                    .foregroundStyle(RR.ink)
                    .padding(.top, 8)
                Text("Pick a meeting and an outcome, for example “Fed cuts 25bp in March”, and see how the market-implied path for the following meetings re-anchors on that assumption.")
                    .font(.rrSans(14))
                    .foregroundStyle(RR.inkMute)
                    .padding(.top, 8)
                RRRule()
                if store.fed.count >= 2 {
                    MethodologyBadgeView()
                        .padding(.top, 16)
                }
                ScenarioBuilderView(snapshots: store.fed)
                    .padding(.top, 24)
            }
            .padding(.horizontal, 24)
            .padding(.vertical, 40)
        }
        .background(RR.cream)
    }
}

// MARK: - ScenarioBuilder (components/ScenarioBuilder.tsx)

private struct ScenarioBuilderView: View {
    let snapshots: [MeetingProbabilities]

    @State private var meetingId: String = ""
    @State private var outcomeId: String = ""

    private var activeMeeting: MeetingProbabilities? {
        snapshots.first { $0.meeting.id == meetingId } ?? snapshots.first
    }

    private var activeOutcome: Outcome? {
        activeMeeting?.outcomes.first { $0.id == outcomeId } ?? activeMeeting?.outcomes.first
    }

    private var conditional: RateMath.ConditionalScenario? {
        guard let meeting = activeMeeting, let outcome = activeOutcome else { return nil }
        return RateMath.buildConditional(
            snapshots: snapshots,
            meetingId: meeting.meeting.id,
            outcomeId: outcome.id
        )
    }

    private let bankLabel = "Federal Reserve"

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            if snapshots.count < 2 {
                Text("Scenarios need current estimates for at least two Fed meetings. Decision dates are available in the calendar.")
                    .font(.rrSans(14))
                    .foregroundStyle(RR.inkMute)
            } else {
                meetingSelector
                outcomeChips
                disclaimer
                baselineCurve
                conditionalCurve
            }
        }
    }

    // MARK: Meeting selector

    private var meetingSelector: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Condition on meeting")
                .font(.rrMono(11))
                .textCase(.uppercase)
                .tracking(0.55)
                .foregroundStyle(RR.inkMute)
            Picker("Condition on meeting", selection: meetingSelection) {
                ForEach(snapshots) { s in
                    Text(RateMath.shortDateYear(s.meeting.meetingDate))
                        .tag(s.meeting.id)
                }
            }
            .pickerStyle(.menu)
            .tint(RR.ink)
            .font(.rrSans(14))
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(RR.cream)
            .overlay(Rectangle().strokeBorder(RR.ink.opacity(0.15), lineWidth: 1))
        }
    }

    private var meetingSelection: Binding<String> {
        Binding(
            get: { activeMeeting?.meeting.id ?? "" },
            set: { selectMeeting($0) }
        )
    }

    // MARK: Outcome chips

    private var outcomeChips: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("…resolves to")
                .font(.rrMono(11))
                .textCase(.uppercase)
                .tracking(0.55)
                .foregroundStyle(RR.inkMute)
            WrappingHStack(spacing: 8, lineSpacing: 8) {
                ForEach(activeMeeting?.outcomes ?? []) { o in
                    let active = o.id == activeOutcome?.id
                    Button {
                        outcomeId = o.id
                    } label: {
                        Text("\(o.label) · \(RateMath.pct0(o.probability * 100))%")
                            .font(.rrMono(12))
                            .foregroundStyle(active ? RR.cut : RR.inkMute)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 4)
                            .overlay(
                                Rectangle()
                                    .strokeBorder(
                                        active ? RR.cut : RR.ink.opacity(0.15),
                                        lineWidth: 1
                                    )
                            )
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    // MARK: Disclaimer

    private var disclaimer: some View {
        (
            Text("What-if scenario. Assumes the subsequent meetings' market-implied distributions are ")
            + Text("unchanged").font(.rrSans(12, weight: .semibold))
            + Text(" (independence) and re-anchors the path on the selected outcome. This is not a forecast.")
        )
        .font(.rrSans(12))
        .foregroundStyle(RR.inkMute)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RR.creamSoft)
        .overlay(alignment: .leading) {
            Rectangle().fill(RR.cut.opacity(0.4)).frame(width: 2)
        }
    }

    // MARK: Baseline curve

    private var baselineCurve: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Baseline from Fed futures")
                .font(.rrMono(11))
                .textCase(.uppercase)
                .tracking(0.55)
                .foregroundStyle(RR.inkMute)
            if let rate = snapshots.first?.anchor {
                ImpliedRateCurveView(
                    snapshots: snapshots,
                    startingRate: rate,
                    bankLabel: bankLabel
                )
            }
        }
    }

    // MARK: Conditional curve

    private var conditionalCurve: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Conditional (\(conditional?.anchorLabel ?? "—"))")
                .font(.rrMono(11))
                .textCase(.uppercase)
                .tracking(0.55)
                .foregroundStyle(RR.cut)
            if let conditional {
                ImpliedRateCurveView(
                    snapshots: conditional.after,
                    startingRate: conditional.startingRate,
                    bankLabel: "\(bankLabel), if \(conditional.anchorLabel)",
                    anchorLabel: conditional.anchorLabel
                )
            } else {
                Text("This is the last scheduled meeting, so there is no subsequent path to project. Pick an earlier meeting.")
                    .font(.rrSans(14))
                    .foregroundStyle(RR.inkMute)
            }
        }
    }

    private func selectMeeting(_ id: String) {
        meetingId = id
        let m = snapshots.first { $0.meeting.id == id }
        outcomeId = m?.outcomes.first?.id ?? ""
    }
}

#Preview {
    ScenariosView().environment(AppDataStore())
}
