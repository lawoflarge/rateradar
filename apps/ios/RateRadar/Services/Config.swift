import Foundation

enum Config {
    /// Production API host. Override at runtime via the `RATERADAR_API_HOST`
    /// environment variable (scheme → Edit scheme → Run → Arguments → Env Vars).
    static let apiHost: String = {
        #if DEBUG
        if let env = ProcessInfo.processInfo.environment["RATERADAR_API_HOST"],
           !env.isEmpty {
            return env
        }
        #endif
        return "https://rateradar-web.vercel.app"
    }()

    static func apiURL(_ path: String) -> URL {
        URL(string: "\(apiHost)\(path)")!
    }

    /// Screenshot mode. Set `RATERADAR_SCREENSHOTS=1` (e.g. via
    /// `SIMCTL_CHILD_RATERADAR_SCREENSHOTS=1 xcrun simctl launch`) to hide
    /// monetization chrome (the banner ad) so App Store screenshot captures
    /// stay clean. No effect on normal runs.
    #if DEBUG
    static let screenshotMode = ProcessInfo.processInfo.environment["RATERADAR_SCREENSHOTS"] == "1"
    static let offlinePreview = screenshotMode ||
        ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil ||
        ProcessInfo.processInfo.environment["XCODE_RUNNING_FOR_PREVIEWS"] == "1"
    #else
    static let screenshotMode = false
    static let offlinePreview = false
    #endif
}
