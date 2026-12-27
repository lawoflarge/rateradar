import Foundation

/// Presentation only. Keep API labels, chart series identifiers, alert baselines
/// and CSV values in their original form, even when the app language changes.
enum RateDisplay {
    static let locale: Locale = {
        let language = Bundle.main.preferredLocalizations.first ?? "en"
        // Keep the original US dates and decimal point for the English app.
        return Locale(identifier: language == "en" ? "en_US_POSIX" : language)
    }()

    static func outcome(_ label: String) -> String {
        switch label {
        case "Hold": return String(localized: "Hold")
        case "-50bp", "-25bp", "+25bp", "+50bp":
            let change = String(label.dropLast(2))
            return String(localized: "\(change)bp")
        default: return label
        }
    }

    /// Keep the original rounding, including negative zero, before substituting
    /// the display separator. Formatting a localized Double can round differently.
    static func decimal(_ rounded: String) -> String {
        rounded.replacingOccurrences(of: ".", with: locale.decimalSeparator ?? ".")
    }

    static func percent(_ value: Double, digits: Int) -> String {
        let number = decimal(String(format: "%.*f", Int32(digits), value))
        return String(localized: "\(number)%")
    }

    static func probability(_ probability: Double) -> String {
        let number = RateMath.pct0(probability * 100)
        return String(localized: "\(number)%")
    }

    static func signedBps(_ value: Double) -> String {
        (value >= 0 ? "+" : "") + RateMath.pct0(value)
    }
}
