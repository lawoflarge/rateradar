import SwiftUI

/// Port of apps/web/src/app/meeting/[id]/page.tsx (mobile rendering) plus its
/// not-found.tsx state. Looks the meeting up in AppDataStore; JsonLd/AdSlot
/// are omitted per the rebuild contract.
struct MeetingDetailView: View {
    let meetingId: String

    @Environment(AppDataStore.self) private var store
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    @Environment(\.requestReview) private var requestReview

    @State private var history: [ProbabilitySeries] = []
    @State private var attemptedLoad = false

    private var snapshot: MeetingProbabilities? { store.meeting(id: meetingId) }

    var body: some View {
        Group {
            if let snapshot {
                content(snapshot)
            } else if let scheduled = store.calendarEntry(id: meetingId) {
                calendarDetails(scheduled)
            } else if !attemptedLoad {
                loading
            } else {
                notFound
            }
        }
        .task(id: meetingId + (snapshot?.snapshotAt ?? "")) {
            attemptedLoad = false
            history = []
            if !store.hasLoaded { await store.loadAll() }
            guard !Task.isCancelled else { return }
            if snapshot == nil {
                let series = await store.history(meetingId: meetingId)
                guard !Task.isCancelled else { return }
                history = series
            }
            attemptedLoad = true
        }
        .task(id: meetingId) {
            guard !Config.offlinePreview else { return }
            do { try await Task.sleep(for: .seconds(1.5)) } catch { return }
            guard !Task.isCancelled, snapshot != nil else { return }
            ReviewPrompt.recordMeetingViewed()
            ReviewPrompt.maybeRequest(requestReview)
        }
    }

    private func calendarDetails(_ meeting: Meeting) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                backLink
                SectionLabel(meeting.bankCode == .fed ? "Federal Reserve" : "European Central Bank")
                Text(RateMath.longDate(meeting.meetingDate))
                    .font(.rrSerif(36, weight: .medium))
                    .foregroundStyle(RR.ink)
                if let release = meeting.release, release > store.now {
                    MeetingCountdownView(meeting: meeting)
                    PolicyReferenceView(bank: meeting.bankCode, now: store.now)
                    Text(meeting.bankCode == .fed
                         ? "No current Fed estimate is available for this decision."
                         : "The ECB calendar shows scheduled decisions. Market estimates are unavailable.")
                        .font(.rrSans(14))
                        .foregroundStyle(RR.inkMute)
                } else if let release = meeting.release {
                    Text("Decision time passed · \(RateMath.berlinTimestamp(release))")
                        .font(.rrSans(14))
                        .foregroundStyle(RR.inkMute)
                }
                if meeting.bankCode == .fed {
                    SectionLabel("Historical estimates")
                    HistoricalChartView(history: history, isLoading: !attemptedLoad)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.vertical, 40)
        }
        .background(RR.cream)
    }

    // MARK: - Page (web: <main className="mx-auto max-w-4xl px-6 py-16">)

    private func content(_ snapshot: MeetingProbabilities) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if let top = snapshot.topOutcome {
                    backLink
                        .padding(.bottom, 32) // mb-8

                    hero(snapshot)
                        .padding(.bottom, 48) // mb-12

                    RRRule()

                    keyFacts(top: top)
                        .padding(.vertical, 40) // my-10

                    RRRule(tone: .soft)

                    // Path context: prior + next meeting
                    VStack(alignment: .leading, spacing: 0) {
                        SectionLabel("Meeting context")
                        MeetingContextView(current: snapshot, all: store.all)
                            .padding(.top, 16) // mt-4
                    }
                    .padding(.vertical, 48) // my-12

                    RRRule(tone: .soft)

                    // Full probability table + chart
                    VStack(alignment: .leading, spacing: 0) {
                        SectionLabel("Full probability table")
                        Text("Outcome distribution")
                            .font(.rrSerif(30, weight: .medium))
                            .foregroundStyle(RR.ink)
                            .padding(.top, 8) // mt-2
                            .padding(.bottom, 24) // mb-6
                        ProbabilityTableView(snapshot: snapshot, showDetailLink: false)
                    }
                    .padding(.vertical, 48) // my-12

                    RRRule(tone: .soft)

                    // Share
                    VStack(alignment: .leading, spacing: 0) {
                        SectionLabel("Share")
                        ShareButtonsView(
                            meetingId: snapshot.meeting.id,
                            meetingDate: snapshot.meeting.meetingDate,
                            bank: snapshot.meeting.bankCode
                        )
                        .padding(.top, 16) // mt-4
                    }
                    .padding(.vertical, 48) // my-12

                    // AdSlot section omitted (contract rule 8)

                    RRRule()

                    footer
                        .padding(.top, 72) // mt-10 + pt-8
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.vertical, 64)
        }
        .background(RR.cream)
    }

    // MARK: - Back nav (web: ← Back to all meetings)

    private var backLink: some View {
        Button {
            dismiss()
        } label: {
            Text("← Back to all meetings")
                .font(.rrSans(14))
                .foregroundStyle(RR.inkMute)
        }
        .buttonStyle(.plain)
    }

    // MARK: - Hero

    private func hero(_ snapshot: MeetingProbabilities) -> some View {
        let bank = snapshot.meeting.bankCode
        return VStack(alignment: .leading, spacing: 0) {
            SectionLabel(
                bank == .fed
                    ? "Federal Reserve (FOMC)"
                    : "European Central Bank (Governing Council)"
            )
            Text(RateMath.longDate(snapshot.meeting.meetingDate))
                .font(.rrSerif(48, weight: .medium))
                .tracking(-0.5)
                .foregroundStyle(RR.ink)
                .padding(.top, 12) // mt-3
            MeetingCountdownView(meeting: snapshot.meeting)
                .foregroundStyle(RR.inkMute)
                .padding(.top, 16) // mt-4
            Text(question(snapshot))
                .font(.rrSerif(24, weight: .medium))
                .foregroundStyle(RR.inkSoft)
                .padding(.top, 24) // mt-6
        }
    }

    private func question(_ snapshot: MeetingProbabilities) -> String {
        let shortDate = RateMath.shortDateYear(snapshot.meeting.meetingDate)
        return snapshot.meeting.bankCode == .fed
            ? "Will the Fed cut rates on \(shortDate)?"
            : "What will the ECB decide on \(shortDate)?"
    }

    // MARK: - Key facts (web: grid gap-8 border-y border-ink/15 py-8 sm:grid-cols-3
    //         → sm: ignored on iPhone, renders stacked single-column)

    private func keyFacts(top: Outcome) -> some View {
        VStack(alignment: .leading, spacing: 32) { // gap-8
            VStack(alignment: .leading, spacing: 0) {
                SectionLabel("Most likely")
                Text(top.label == "Hold" ? "Hold rates" : "Move \(top.label)")
                    .font(.rrSerif(24, weight: .medium))
                    .foregroundStyle(RR.ink)
                    .padding(.top, 8) // mt-2
            }

            VStack(alignment: .leading, spacing: 0) {
                SectionLabel("Probability")
                Text(String(format: "%.1f%%", top.probability * 100))
                    .font(.rrMono(24, weight: .medium))
                    .foregroundStyle(RR.ink)
                    .padding(.top, 8) // mt-2
            }

            VStack(alignment: .leading, spacing: 0) {
                SectionLabel("Data source")
                Text("Fed funds futures")
                    .font(.rrSans(16))
                    .foregroundStyle(RR.inkSoft)
                    .padding(.top, 8)
                MethodologyBadgeView()
                    .padding(.top, 8)
            }
        }
        .padding(.vertical, 32) // py-8
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(alignment: .top) {
            Rectangle().fill(RR.ink.opacity(0.15)).frame(height: 1) // border-y
        }
        .overlay(alignment: .bottom) {
            Rectangle().fill(RR.ink.opacity(0.15)).frame(height: 1)
        }
    }

    // MARK: - Footer

    private var footer: some View {
        Text(footerText)
            .font(.rrSans(14))
            .foregroundStyle(RR.inkMute)
            .environment(\.openURL, OpenURLAction { _ in
                router.navigate(.methodology)
                return .handled
            })
    }

    private var footerText: AttributedString {
        var text = AttributedString(
            "Estimates can change when new closing prices arrive. See "
        )
        var link = AttributedString("methodology")
        link.link = URL(string: "rateradar://methodology")
        link.foregroundColor = RR.cut
        text += link
        text += AttributedString(" for the full calculation. Not financial advice.")
        return text
    }

    // MARK: - Loading (native-only interim while the store fetches)

    private var loading: some View {
        ZStack {
            RR.cream.ignoresSafeArea()
            ProgressView()
                .tint(RR.inkMute)
        }
    }

    // MARK: - Not found (web: meeting/[id]/not-found.tsx, max-w-3xl px-6 py-24)

    private var notFound: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("Meeting not found")
                    .font(.rrSans(30, weight: .semibold))
                    .foregroundStyle(RR.ink)
                Text("We couldn't find a meeting with that ID. It may have been removed or the link is incorrect.")
                    .font(.rrSans(16))
                    .foregroundStyle(RR.inkMute)
                    .padding(.top, 16) // mt-4
                Button {
                    dismiss()
                } label: {
                    Text("← Back to all meetings")
                        .font(.rrSans(16))
                        .foregroundStyle(RR.cut)
                }
                .buttonStyle(.plain)
                .padding(.top, 24) // mt-6
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.vertical, 96)
        }
        .background(RR.cream)
    }
}

#Preview {
    NavigationStack {
        MeetingDetailView(meetingId: "FED-2027-01-27")
    }
    .environment(AppDataStore())
    .environment(Router())
}
