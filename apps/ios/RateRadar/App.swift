import SwiftUI

@main
struct RateRadarApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @Environment(\.scenePhase) private var scenePhase

    @State private var store = AppDataStore()
    @State private var showOnboarding = !OnboardingStore.hasCompleted
    @State private var adForegroundID: UUID?

    var body: some Scene {
        WindowGroup {
            Group {
                if showOnboarding {
                    OnboardingView {
                        showOnboarding = false
                    }
                } else {
                    RootView()
                }
            }
            .environment(store)
            .preferredColorScheme(.light)
            .task {
                if !Config.offlinePreview {
                    UIApplication.shared.isIdleTimerDisabled = true
                    ReviewPrompt.recordLaunch()
                }
                await store.resume()
            }
            .onReceive(NotificationCenter.default.publisher(for: UIApplication.significantTimeChangeNotification)) { _ in
                store.refreshClock()
            }
        }
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .active {
                store.refreshClock()
                Task { await store.resume() }
            }
            guard !Config.offlinePreview else { return }
            // ATT/ads init only once the scene is foreground-active, +600ms —
            // never earlier (Guideline 2.1 lesson, see AdsManager).
            if newPhase == .active, adForegroundID == nil {
                let id = UUID()
                adForegroundID = id
                Task {
                    do { try await Task.sleep(for: .milliseconds(600)) } catch { return }
                    guard adForegroundID == id else { return }
                    guard scenePhase == .active else {
                        adForegroundID = nil
                        return
                    }
                    await AdsManager.shared.initAds()
                }
            }
            if newPhase == .background {
                // Retry a failed consent update on a real foreground transition,
                // never just because a permission sheet closed.
                adForegroundID = nil
                AlertScheduler.scheduleBackgroundRefresh()
            }
        }
    }
}
