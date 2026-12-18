import SwiftUI
import StoreReviewSupport

/// Navigation stays available above each screen.
struct RootView: View {
    @Environment(AppDataStore.self) private var store
    @Environment(\.scenePhase) private var scenePhase
    @State private var router = Router()
    @State private var deepLink = DeepLinkCenter.shared
    @State private var review = ReviewOpportunity()
    @State private var gate = ReviewGate()

    var body: some View {
        let boundary = store.nextBoundary()
        let available = !Config.offlinePreview && scenePhase == .active && !store.isLoading
            && deepLink.pendingMeetingId == nil && !AdsManager.shared.blocksReview
        let snapshot = available ? gate.meetingID.flatMap { store.meeting(id: $0) } : nil
        let idle = available && ReviewGate.isList(router.path) && !store.fed.isEmpty
        VStack(spacing: 0) {
            NavBarView()

            NavigationStack(path: $router.path) {
                DashboardView()
                    .toolbar(.hidden, for: .navigationBar)
                    .navigationDestination(for: Route.self) { route in
                        destination(for: route)
                            .toolbar(.hidden, for: .navigationBar)
                    }
            }

            if !Config.offlinePreview { BannerAdSlot() }
        }
        .background(RR.cream.ignoresSafeArea())
        .environment(router)
        .environment(review)
        .reviewWhenIdle(review, isIdle: idle)
        .onChange(of: snapshot) { _, snapshot in
            gate.displayed(snapshot)
        }
        .onChange(of: router.path) { oldPath, newPath in
            let qualifies = newPath.count > oldPath.count && newPath.last?.isQualifyingEvent == true
            let showedAd = qualifies && !Config.offlinePreview && AdsManager.shared.onQualifyingEvent()
            let completed = gate.navigated(from: oldPath, to: newPath, showedAd: showedAd, current: snapshot)
            if completed && idle {
                review.completed()
            } else {
                review.cancel()
            }
        }
        .onChange(of: deepLink.pendingMeetingId) { _, id in
            consumeDeepLink(id)
        }
        .onChange(of: deepLink.foregroundNoticeID) {
            gate = ReviewGate()
            review.cancel()
        }
        .task(id: boundary) {
            do { try await Task.sleep(for: .seconds(max(0, boundary.timeIntervalSinceNow))) }
            catch { return }
            store.refreshClock()
        }
        .onChange(of: store.fed, initial: true) { _, rows in
            if store.hasLoaded { AlertScheduler.recordSnapshots(meetings: rows) }
        }
        .task {
            store.refreshClock()
            consumeDeepLink(deepLink.pendingMeetingId)
        }
        .task(id: scenePhase) {
            // Permission can change in Settings while any screen is visible.
            guard scenePhase == .active, !Config.offlinePreview else { return }
            await AlertScheduler.rescheduleMeetingReminders()
            AlertScheduler.scheduleBackgroundRefresh()
        }
    }

    /// A tapped notification routes to its meeting detail, then clears the flag.
    private func consumeDeepLink(_ id: String?) {
        guard let id else { return }
        gate.openedNotification(id)
        review.cancel()
        if router.path.last != .meeting(id) {
            router.navigate(.meeting(id))
        }
        deepLink.pendingMeetingId = nil
    }

    @ViewBuilder
    private func destination(for route: Route) -> some View {
        switch route {
        case .fed: FedHubView()
        case .ecb: ECBHubView()
        case .meeting(let id): MeetingDetailView(meetingId: id)
        case .compare: CompareView()
        case .scenarios: ScenariosView()
        case .methodology: MethodologyView()
        case .glossary: GlossaryView()
        case .glossaryTerm(let slug): GlossaryTermView(slug: slug)
        case .brokers: BrokersView()
        case .about: AboutView()
        case .privacy: PrivacyView()
        case .alerts: AlertsView()
        }
    }
}

/// Native Menu and ShareLink can present without a route or scene change.
/// Observe interaction without replacing the controls' accessibility actions.
struct CancelReviewOnInteraction: ViewModifier {
    @Environment(ReviewOpportunity.self) private var review: ReviewOpportunity?
    @AccessibilityFocusState private var accessibilityFocused: Bool
    @FocusState private var keyboardFocused: Bool

    func body(content: Content) -> some View {
        content
            .simultaneousGesture(LongPressGesture(minimumDuration: 0).onEnded { _ in review?.cancel() })
            .accessibilityFocused($accessibilityFocused)
            .focused($keyboardFocused)
            .onChange(of: accessibilityFocused || keyboardFocused) { _, focused in
                if focused { review?.cancel() }
            }
    }
}
