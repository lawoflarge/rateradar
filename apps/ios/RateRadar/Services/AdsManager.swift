import SwiftUI
import Observation
import GoogleMobileAds
import UserMessagingPlatform
import AppTrackingTransparency

/// Native port of apps/ios-expo/src/lib/{ads,interstitial}.ts.
///
/// Init ordering is load-bearing (Guideline 2.1 rejection 50741e54): the ATT
/// prompt MUST be requested only after the app is foreground-active (+600ms),
/// never during launch — iOS silently drops it otherwise. Order:
/// active → +600ms → ATT (if undetermined) → UMP consent → SDK start → preload.
@MainActor
@Observable
final class AdsManager {
    static let shared = AdsManager()

    #if DEBUG
    static let bannerUnitId = "ca-app-pub-3940256099942544/2934735716" // Google test
    static let interstitialUnitId = "ca-app-pub-3940256099942544/4411468910" // Google test
    #else
    static let bannerUnitId = "ca-app-pub-6563643868702361/6751953637"
    static let interstitialUnitId = "ca-app-pub-6563643868702361/7124163774"
    #endif

    private static let lastShownKey = "rr.interstitial.lastShownTs.v1"

    private enum Consent { case pending, checking, allowed, unavailable }
    private enum SDK { case idle, starting, started }
    private var consent = Consent.pending
    private var sdk = SDK.idle
    private var trackingChecked = false
    private(set) var privacyOptionsRequired = false
    private(set) var privacyOptionsFailed = false
    fileprivate private(set) var generation = 0
    private var loadingInterstitial = false
    private var interstitial: InterstitialAd?
    private var policyState = InterstitialPolicy.State()
    private let interstitialDelegate = InterstitialDelegate()

    private init() {
        policyState.lastShownTs = UserDefaults.standard.double(forKey: Self.lastShownKey)
        interstitialDelegate.manager = self
    }

    var checkingConsent: Bool { consent == .checking }
    fileprivate var presentingBannerID: ObjectIdentifier?
    var blocksReview: Bool { consent == .pending || checkingConsent || presentingBannerID != nil }

    fileprivate func clearBannerPresentation(_ banner: BannerView) {
        if presentingBannerID == ObjectIdentifier(banner) { presentingBannerID = nil }
    }

    fileprivate var sdkReady: Bool {
        !Config.offlinePreview && consent == .allowed && sdk == .started
            && UMPConsentInformation.sharedInstance.canRequestAds
    }

    /// Retry an interrupted update on foreground. A completed choice is final
    /// until the user explicitly opens privacy options.
    func initAds() async {
        guard !Config.offlinePreview, !checkingConsent,
              UIApplication.shared.applicationState == .active else { return }
        let info = UMPConsentInformation.sharedInstance
        guard consent == .pending else {
            updatePrivacyOptions()
            if consent == .allowed, !info.canRequestAds {
                consent = .unavailable
                discardAds()
            }
            return
        }

        consent = .checking
        if !trackingChecked {
            trackingChecked = true
            if ATTrackingManager.trackingAuthorizationStatus == .notDetermined {
                _ = await ATTrackingManager.requestTrackingAuthorization()
            }
        }

        let parameters = UMPRequestParameters()
        parameters.tagForUnderAgeOfConsent = false
        do {
            try await info.requestConsentInfoUpdate(with: parameters)
            updatePrivacyOptions()
            if info.consentStatus == .required {
                guard info.formStatus == .available,
                      UIApplication.shared.applicationState == .active,
                      let root = Self.rootViewController() else {
                    consent = .pending
                    return
                }
                try await UMPConsentForm.loadAndPresentIfRequired(from: root)
            }
        } catch {
            updatePrivacyOptions()
            consent = .pending
            return
        }
        privacyOptionsFailed = false
        await finishConsent()
    }

    private func finishConsent() async {
        updatePrivacyOptions()
        guard UMPConsentInformation.sharedInstance.canRequestAds else {
            consent = .unavailable
            return
        }
        consent = .allowed
        guard sdk != .starting else { return }
        if sdk == .idle {
            sdk = .starting
            MobileAds.shared.requestConfiguration.maxAdContentRating = GADMaxAdContentRating.parentalGuidance
            MobileAds.shared.requestConfiguration.tagForChildDirectedTreatment = NSNumber(value: false)
            MobileAds.shared.requestConfiguration.tagForUnderAgeOfConsent = NSNumber(value: false)
            await MobileAds.shared.start()
            sdk = .started
        }
        await preloadInterstitial()
    }

    // UMP isn't observable. Keep an existing entry visible during a failed update.
    private func updatePrivacyOptions() {
        let status = UMPConsentInformation.sharedInstance.privacyOptionsRequirementStatus
        if status != .unknown { privacyOptionsRequired = status == .required }
    }

    func presentPrivacyOptions() {
        guard !Config.offlinePreview, privacyOptionsRequired, !checkingConsent,
              UIApplication.shared.applicationState == .active,
              let root = Self.rootViewController() else { return }
        let previous = consent
        privacyOptionsFailed = false
        consent = .checking
        discardAds()
        UMPConsentForm.presentPrivacyOptionsForm(from: root) { [weak self] error in
            Task { @MainActor in
                guard let self else { return }
                self.privacyOptionsFailed = error != nil
                if self.privacyOptionsFailed, previous != .allowed {
                    // A failed form cannot authorize a request or clear a pending retry.
                    self.updatePrivacyOptions()
                    self.consent = previous
                    return
                }
                await self.finishConsent()
            }
        }
    }

    private func discardAds() {
        generation += 1
        loadingInterstitial = false
        interstitial?.fullScreenContentDelegate = nil
        interstitial = nil
        policyState.adLoaded = false
    }

    // MARK: - Interstitial lifecycle (interstitial.ts)

    private func preloadInterstitial() async {
        guard sdkReady, interstitial == nil, !loadingInterstitial else { return }
        let requestGeneration = generation
        loadingInterstitial = true
        defer { if generation == requestGeneration { loadingInterstitial = false } }
        do {
            let ad = try await InterstitialAd.load(
                with: Self.interstitialUnitId, request: Request()
            )
            guard generation == requestGeneration, sdkReady else { return }
            ad.fullScreenContentDelegate = interstitialDelegate
            interstitial = ad
            policyState.adLoaded = true
        } catch {
            guard generation == requestGeneration else { return }
            policyState.adLoaded = false
        }
    }

    /// Qualifying events: navigation to meeting detail or compare
    /// (web NativeNavBridge → App.tsx onQualifyingEvent parity).
    func onQualifyingEvent() -> Bool {
        policyState.count += 1
        guard sdkReady else { return false }
        let nowMs = Date().timeIntervalSince1970 * 1000
        if InterstitialPolicy.shouldShow(policyState, nowMs: nowMs),
           let ad = interstitial, let root = Self.rootViewController() {
            ad.present(from: root)
            return true
        } else if interstitial == nil {
            Task { await preloadInterstitial() }
        }
        return false
    }

    fileprivate func interstitialDismissed(_ ad: FullScreenPresentingAd) {
        guard interstitial === ad else { return }
        interstitial = nil
        policyState.adLoaded = false
        policyState.shownThisSession += 1
        policyState.lastShownTs = Date().timeIntervalSince1970 * 1000
        UserDefaults.standard.set(policyState.lastShownTs, forKey: Self.lastShownKey)
        Task { await preloadInterstitial() }
    }

    fileprivate func interstitialFailedToPresent(_ ad: FullScreenPresentingAd) {
        guard interstitial === ad else { return }
        interstitial = nil
        policyState.adLoaded = false
        Task { await preloadInterstitial() }
    }

    static func rootViewController() -> UIViewController? {
        UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap(\.windows)
            .first(where: \.isKeyWindow)?
            .rootViewController
    }
}

@MainActor
private final class InterstitialDelegate: NSObject, FullScreenContentDelegate {
    weak var manager: AdsManager?

    func adDidDismissFullScreenContent(_ ad: FullScreenPresentingAd) {
        manager?.interstitialDismissed(ad)
    }

    func ad(_ ad: FullScreenPresentingAd, didFailToPresentFullScreenContentWithError error: Error) {
        manager?.interstitialFailedToPresent(ad)
    }
}

// MARK: - Anchored adaptive banner (BannerAdSlot.tsx parity)

struct BannerAdSlot: View {
    // Reserve the adaptive height up front (RNGMA parity) — a zero-height
    // banner view fails to load with "Invalid ad width or height".
    @State private var bannerHeight: CGFloat = currentOrientationAnchoredAdaptiveBanner(
        width: UIScreen.main.bounds.width
    ).size.height

    var body: some View {
        // Mount the banner only once the Mobile Ads SDK has started —
        // loading earlier fails permanently (no retry on GADBannerView).
        Group {
            if Config.screenshotMode {
                // App Store screenshot capture: hide monetization chrome.
                Color.clear.frame(height: 0)
            } else if AdsManager.shared.sdkReady {
                BannerAdView(height: $bannerHeight, generation: AdsManager.shared.generation)
                    .id(AdsManager.shared.generation)
                    .frame(height: bannerHeight)
                    .frame(maxWidth: .infinity)
            } else {
                Color.clear.frame(height: 0)
            }
        }
        .background(RR.cream)
    }
}

private struct BannerAdView: UIViewRepresentable {
    @Binding var height: CGFloat
    let generation: Int

    func makeUIView(context: Context) -> BannerView {
        let width = UIScreen.main.bounds.width
        let adSize = currentOrientationAnchoredAdaptiveBanner(width: width)
        let banner = BannerView(adSize: adSize)
        // Give the view concrete bounds before load() — the SDK validates the
        // view size, and SwiftUI has not laid the representable out yet.
        banner.frame = CGRect(origin: .zero, size: adSize.size)
        banner.adUnitID = AdsManager.bannerUnitId
        banner.rootViewController = AdsManager.rootViewController()
        banner.delegate = context.coordinator
        if context.coordinator.canLoad(banner) { banner.load(Request()) }
        return banner
    }

    func updateUIView(_ uiView: BannerView, context: Context) {}

    static func dismantleUIView(_ uiView: BannerView, coordinator: Coordinator) {
        AdsManager.shared.clearBannerPresentation(uiView)
        uiView.delegate = nil
        uiView.rootViewController = nil
    }

    func makeCoordinator() -> Coordinator { Coordinator(height: $height, generation: generation) }

    @MainActor
    final class Coordinator: NSObject, BannerViewDelegate {
        @Binding var height: CGFloat
        private let generation: Int
        private var retries = 0
        init(height: Binding<CGFloat>, generation: Int) {
            _height = height
            self.generation = generation
        }

        func canLoad(_ banner: BannerView) -> Bool {
            banner.delegate === self && AdsManager.shared.generation == generation && AdsManager.shared.sdkReady
        }

        func bannerViewDidReceiveAd(_ bannerView: BannerView) {
            guard canLoad(bannerView) else { return }
            height = bannerView.adSize.size.height
        }

        func bannerViewWillPresentScreen(_ bannerView: BannerView) {
            guard bannerView.delegate === self else { return }
            AdsManager.shared.presentingBannerID = ObjectIdentifier(bannerView)
        }

        func bannerViewDidDismissScreen(_ bannerView: BannerView) {
            AdsManager.shared.clearBannerPresentation(bannerView)
        }

        func bannerView(_ bannerView: BannerView, didFailToReceiveAdWithError error: Error) {
            guard canLoad(bannerView) else { return }
            // The first load can race SwiftUI layout ("Invalid ad width or
            // height" while bounds are still zero) — retry once laid out.
            guard retries < 5 else {
                height = 0
                return
            }
            retries += 1
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self, weak bannerView] in
                guard let self, let bannerView, self.canLoad(bannerView) else { return }
                bannerView.load(Request())
            }
        }
    }
}
