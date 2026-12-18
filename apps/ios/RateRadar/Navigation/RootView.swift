import SwiftUI

/// Navigation stays available above each screen.
struct RootView: View {
    @Environment(AppDataStore.self) private var store
    @Environment(\.scenePhase) private var scenePhase
    @State private var router = Router()
    @State private var deepLink = DeepLinkCenter.shared

    var body: some View {
        let boundary = store.nextBoundary()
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
        .onChange(of: router.path) { oldPath, newPath in
            // Web NativeNavBridge parity: each navigation TO /meeting/* or
            // /compare is one qualifying interstitial event.
            guard newPath.count > oldPath.count, let pushed = newPath.last else { return }
            if !Config.offlinePreview, pushed.isQualifyingEvent {
                AdsManager.shared.onQualifyingEvent()
            }
        }
        .onChange(of: deepLink.pendingMeetingId) { _, id in
            consumeDeepLink(id)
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
