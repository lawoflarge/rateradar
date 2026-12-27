import Foundation

/// Pure logic for RateRadar alerts — meeting reminders and rate-shift alerts.
/// No I/O, no UNUserNotificationCenter: all scheduling and persistence lives in
/// AlertScheduler. Kept pure so the trigger rules are unit-tested, in the
/// same spirit as InterstitialPolicy.
///
/// Two alert kinds:
///  - Meeting reminder: a deterministic heads-up the evening before and the
///    morning of each upcoming Fed/ECB decision, including its Berlin time.
///  - Rate-shift alert: fired from a background refresh when the most-likely
///    outcome for a meeting flips, or its probability moves by at least
///    `thresholdPP` percentage points since the last seen snapshot. This is the
///    "heads-up when odds move sharply" the onboarding has always promised.
enum AlertEngine {

    // MARK: - Snapshot persisted between background refreshes

    /// The most-likely outcome last seen for one meeting. Compared against a
    /// fresh fetch to detect a sharp move.
    struct OutcomeSnapshot: Codable, Equatable {
        var meetingId: String
        var topLabel: String
        var topProbability: Double   // 0...1
        var capturedAt: Date?
        var expiresAt: Date?

        func isUsable(at now: Date, before next: Date) -> Bool {
            guard let capturedAt, let expiresAt else { return false }
            return capturedAt < next && next <= now && now < expiresAt
        }
    }

    /// Default trigger: the leading probability moves by at least this many
    /// percentage points, or the leading outcome itself changes.
    static let defaultThresholdPP: Double = 8

    struct ShiftAlert: Equatable {
        var meetingId: String
        var title: String
        var body: String
    }

    // MARK: - Formatting

    /// 0...1 probability to a whole percent (matches the glanceable copy style).
    static func pct(_ p: Double) -> Int {
        Int((max(0, min(1, p)) * 100).rounded())
    }

    /// "+12" / "-9" / "+0" — signed percentage-point delta, no dash characters.
    static func signedPP(_ deltaPP: Double) -> String {
        let r = Int(deltaPP.rounded())
        return r >= 0 ? "+\(r)" : "\(r)"
    }

    // MARK: - Rate-shift detection

    /// Returns an alert when the leading outcome flipped or moved past the
    /// threshold versus `previous`. Returns nil on the first run (no baseline)
    /// or when the move is within noise.
    static func detectShift(
        bankShort: String,
        previous: OutcomeSnapshot?,
        currentTopLabel: String,
        currentTopProbability: Double,
        meetingId: String,
        thresholdPP: Double = defaultThresholdPP
    ) -> ShiftAlert? {
        guard let prev = previous, prev.meetingId == meetingId else { return nil }
        let flipped = prev.topLabel != currentTopLabel
        let deltaPP = (currentTopProbability - prev.topProbability) * 100
        guard flipped || abs(deltaPP) >= thresholdPP else { return nil }

        let nowPct = pct(currentTopProbability)
        if flipped {
            return ShiftAlert(
                meetingId: meetingId,
                title: String(localized: "\(bankShort) odds flipped"),
                body: String(localized: "\(RateDisplay.outcome(currentTopLabel)) is now the most likely call at \(nowPct)%. Tap to see the shift.")
            )
        }
        return ShiftAlert(
            meetingId: meetingId,
            title: String(localized: "\(bankShort) odds moved sharply"),
            body: String(localized: "\(RateDisplay.outcome(currentTopLabel)) odds are \(nowPct)% (\(signedPP(deltaPP)) pts). Tap to see the shift.")
        )
    }

    // MARK: - Meeting reminder copy

    enum ReminderKind { case dayBefore, meetingDay }

    // Reminders are scheduled weeks in advance. Never embed a market snapshot.
    static func reminderContent(meeting: Meeting, kind: ReminderKind) -> (title: String, body: String)? {
        guard let release = meeting.release else { return nil }
        let bank = meeting.bankCode.shortName
        let title = kind == .dayBefore
            ? String(localized: "\(bank) decides tomorrow")
            : String(localized: "\(bank) decides today")
        return (title, String(localized: "Scheduled decision · \(RateMath.berlinTimestamp(release))"))
    }

    static func reminderComponents(for meeting: Meeting, kind: ReminderKind, now: Date) -> DateComponents? {
        let calendar = RateMath.berlin
        guard meeting.status == .scheduled, let day = meeting.date,
              let base = calendar.date(byAdding: .day, value: kind == .dayBefore ? -1 : 0, to: day),
              let fire = calendar.date(bySettingHour: kind == .dayBefore ? 18 : 8, minute: 0, second: 0, of: base),
              fire > now else { return nil }
        return calendar.dateComponents([.calendar, .timeZone, .year, .month, .day, .hour, .minute], from: fire)
    }
}
