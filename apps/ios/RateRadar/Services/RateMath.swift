import Foundation

/// Shared derived-number math + date formatting, ported 1:1 from
/// apps/web/src/lib/{policy-rates,movement,scenario}.ts and the
/// MostLikelyPath / ImpliedRateCurve components.
enum RateMath {
    // MARK: - Policy rates (lib/policy-rates.ts)

    /// Dated references, never evergreen defaults. Stop at the next scheduled decision.
    /// https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a1.htm
    /// https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261217~97b834c192.en.html
    static func publishedRate(_ bank: BankCode, at now: Date) -> Double? {
        let day = berlinDay(now)
        switch bank {
        case .fed:
            guard let effective = newYorkDayStart("2026-12-10"), now >= effective,
                  DecisionCalendar.previousFed(at: now)?.meetingDate == "2026-12-09"
            else { return nil }
            return 4.125
        case .ecb:
            guard let announcement = DecisionCalendar.meeting(id: "ECB-2026-12-17")?.release,
                  now >= announcement,
                  DecisionCalendar.upcoming(.ecb, at: now).first?.meetingDate == "2027-02-04"
            else { return nil }
            return day < "2026-12-23" ? 2.50 : 2.75
        }
    }

    // MARK: - Expected change / cumulative path (MostLikelyPath.tsx)

    /// Probability-weighted expected change in bps for one meeting: Σ p·Δ.
    static func expectedDeltaBps(_ s: MeetingProbabilities) -> Double {
        s.outcomes.reduce(0) { $0 + $1.probability * Double($1.deltaBps) }
    }

    struct PathEntry {
        let snapshot: MeetingProbabilities
        let expectedDelta: Double
        let cumulative: Double
    }

    /// Running cumulative expected bps across upcoming meetings, in order.
    static func pathEntries(_ snapshots: [MeetingProbabilities], maxMeetings: Int = 8) -> [PathEntry] {
        var acc: [PathEntry] = []
        for s in snapshots.prefix(maxMeetings) {
            let expected = expectedDeltaBps(s)
            let prev = acc.last?.cumulative ?? 0
            acc.append(PathEntry(snapshot: s, expectedDelta: expected, cumulative: prev + expected))
        }
        return acc
    }

    // MARK: - Implied rate curve (ImpliedRateCurve.tsx)

    struct CurvePoint: Identifiable {
        let id = UUID()
        let label: String
        let fullLabel: String
        let rate: Double
    }

    /// Expected policy rate at each meeting, chained from the current rate
    /// ("Now" anchor + one point per meeting).
    static func curvePoints(
        _ snapshots: [MeetingProbabilities],
        startingRate: Double,
        anchorLabel: String = String(localized: "Now")
    ) -> [CurvePoint] {
        var points = [CurvePoint(label: anchorLabel, fullLabel: anchorLabel, rate: startingRate)]
        for s in snapshots {
            let prev = points[points.count - 1].rate
            let next = prev + expectedDeltaBps(s) / 100 // bps -> percent
            points.append(CurvePoint(
                label: shortDate(s.meeting.meetingDate),
                fullLabel: weekdayShortDate(s.meeting.meetingDate),
                rate: next
            ))
        }
        return points
    }

    // MARK: - Conditional scenarios (lib/scenario.ts)

    struct ConditionalScenario {
        let startingRate: Double
        let after: [MeetingProbabilities]
        let anchorLabel: String
    }

    static func buildConditional(
        snapshots: [MeetingProbabilities],
        meetingId: String,
        outcomeId: String
    ) -> ConditionalScenario? {
        guard let idx = snapshots.firstIndex(where: { $0.meeting.id == meetingId }),
              let outcome = snapshots[idx].outcomes.first(where: { $0.id == outcomeId })
        else { return nil }
        let after = Array(snapshots.dropFirst(idx + 1))
        guard !after.isEmpty else { return nil }
        return ConditionalScenario(
            startingRate: outcome.postMeetingRate,
            after: after,
            anchorLabel: String(localized: "\(shortDate(snapshots[idx].meeting.meetingDate)): \(RateDisplay.outcome(outcome.label))")
        )
    }

    // MARK: - Movement over a recent window (lib/movement.ts)

    struct OutcomeMovement {
        let deltaPp: Double
        let windowDays: Int
        let baselineProbability: Double
    }

    struct Movements {
        let windowDays: Int
        let byLabel: [String: OutcomeMovement]
    }

    private static func pickBaseline(
        _ series: [ProbabilityPoint], windowDays: Int
    ) -> (probability: Double, actualWindowDays: Int)? {
        guard !series.isEmpty else { return nil }
        if series.count == 1 { return (series[0].probability, 0) }

        let sorted = series.sorted { ($0.date ?? .distantPast) < ($1.date ?? .distantPast) }
        guard let latest = sorted.last?.date,
              let cutoff = berlin.date(byAdding: .day, value: -windowDays, to: latest) else { return nil }

        let onOrBefore = sorted.filter { ($0.date ?? .distantFuture) <= cutoff }
        let baseline = onOrBefore.last ?? sorted[0]
        let actualDays = berlin.dateComponents(
            [.day], from: berlin.startOfDay(for: baseline.date ?? latest), to: berlin.startOfDay(for: latest)
        ).day ?? 0
        return (baseline.probability, actualDays)
    }

    static func computeMovements(
        history: [ProbabilitySeries]?, windowDays: Int = 7
    ) -> Movements? {
        guard let history, !history.isEmpty else { return nil }
        var byLabel: [String: OutcomeMovement] = [:]
        var maxActualWindow = 0
        for s in history where !s.series.isEmpty {
            let sorted = s.series.sorted { ($0.date ?? .distantPast) < ($1.date ?? .distantPast) }
            guard let latest = sorted.last,
                  let baseline = pickBaseline(s.series, windowDays: windowDays) else { continue }
            byLabel[s.label] = OutcomeMovement(
                deltaPp: (latest.probability - baseline.probability) * 100,
                windowDays: baseline.actualWindowDays,
                baselineProbability: baseline.probability
            )
            maxActualWindow = max(maxActualWindow, baseline.actualWindowDays)
        }
        guard !byLabel.isEmpty else { return nil }
        return Movements(windowDays: maxActualWindow != 0 ? maxActualWindow : windowDays, byLabel: byLabel)
    }

    /// JS parity for 0-decimal rounding: Math.round/toFixed(0) round half AWAY
    /// from zero (printf "%.0f" rounds half-to-even) and keep "-0" for small
    /// negatives (e.g. cumulative -0.4 bps renders "-0" like toFixed).
    static func pct0(_ value: Double) -> String {
        let r = value.rounded(.toNearestOrAwayFromZero)
        if r == 0 && value < 0 { return "-0" }
        return String(format: "%.0f", r)
    }

    enum DeltaSign { case up, down, flat }

    /// formatDelta from lib/movement.ts: "▲ +4.2pp" / "▼ −3.1pp" / "· flat" semantics.
    static func formatDelta(_ deltaPp: Double) -> (sign: DeltaSign, label: String) {
        let rounded = (deltaPp * 10).rounded() / 10
        if rounded == 0 { return (.flat, "0.0pp") }
        if rounded > 0 { return (.up, "+" + String(format: "%.1f", rounded) + "pp") }
        return (.down, String(format: "%.1f", rounded) + "pp")
    }

    // MARK: - Display in Berlin, with policy decisions in each bank’s own time zone

    private static func calendar(_ zone: String) -> Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: zone)!
        return calendar
    }

    static let berlin = calendar("Europe/Berlin")
    static let newYork = calendar("America/New_York")

    private static func formatter(_ format: String, calendar: Calendar = berlin) -> DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.calendar = calendar
        f.timeZone = calendar.timeZone
        f.dateFormat = format
        return f
    }

    // Only calendar labels follow the app language. Wire dates, clocks and CSV
    // timestamps keep their fixed Gregorian, POSIX and time zone conventions.
    private static func displayFormatter(_ template: String) -> DateFormatter {
        let f = DateFormatter()
        f.locale = RateDisplay.locale
        f.calendar = berlin
        f.timeZone = berlin.timeZone
        f.setLocalizedDateFormatFromTemplate(template)
        return f
    }

    private static let shortF = displayFormatter("MMMd")
    private static let shortYearF = displayFormatter("yMMMd")
    private static let weekdayShortF = displayFormatter("EMMMd")
    private static let longF = displayFormatter("yMMMMEEEEd")
    private static let mediumF = displayFormatter("yMMMMd")
    private static let isoDayF = formatter("yyyy-MM-dd")

    private static let newYorkDayF = formatter("yyyy-MM-dd", calendar: newYork)
    private static let exportF = formatter("yyyy-MM-dd'T'HH:mm:ss.SSSXXXXX")
    private static let timeF = formatter("HH:mm")

    static func parseISODay(_ iso: String) -> Date? {
        guard let day = isoDayF.date(from: iso), isoDayF.string(from: day) == iso else { return nil }
        return day
    }

    static func newYorkDayStart(_ iso: String) -> Date? {
        guard let day = newYorkDayF.date(from: iso), newYorkDayF.string(from: day) == iso else { return nil }
        return day
    }

    // Foundation accepts trailing text and normalizes dates such as February 29
    // in a non-leap year. A quote must name one unambiguous instant.
    private static let timestampPattern = try! NSRegularExpression(
        pattern: #"^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)\z"#
    )

    static func parseTimestamp(_ value: String) -> Date? {
        let range = NSRange(value.startIndex..<value.endIndex, in: value)
        guard timestampPattern.firstMatch(in: value, range: range) != nil,
              parseISODay(String(value.prefix(10))) != nil else { return nil }
        let format = Date.ISO8601FormatStyle(includingFractionalSeconds: value.contains("."))
        return try? format.parse(value)
    }

    static func berlinISOTime(_ date: Date) -> String { exportF.string(from: date) }
    static func berlinTime(_ date: Date) -> String { timeF.string(from: date) }
    static func berlinDay(_ date: Date) -> String { isoDayF.string(from: date) }
    static func berlinTimestamp(_ date: Date) -> String {
        String(localized: "\(shortYearF.string(from: date)) · \(berlinTime(date)) Berlin")
    }

    static func daysUntil(_ day: String, now: Date) -> Int? {
        guard let target = parseISODay(day) else { return nil }
        return berlin.dateComponents([.day], from: berlin.startOfDay(for: now), to: target).day
    }

    static func shortDate(_ date: Date) -> String { shortF.string(from: date) }

    /// "Jun 17"
    static func shortDate(_ isoDay: String) -> String {
        guard let d = parseISODay(isoDay) else { return isoDay }
        return shortF.string(from: d)
    }

    /// "Jun 17, 2026"
    static func shortDateYear(_ isoDay: String) -> String {
        guard let d = parseISODay(isoDay) else { return isoDay }
        return shortYearF.string(from: d)
    }

    /// "Wed, Jun 17"
    static func weekdayShortDate(_ isoDay: String) -> String {
        guard let d = parseISODay(isoDay) else { return isoDay }
        return weekdayShortF.string(from: d)
    }

    /// "Wednesday, June 17, 2026"
    static func longDate(_ isoDay: String) -> String {
        guard let d = parseISODay(isoDay) else { return isoDay }
        return longF.string(from: d)
    }

    /// "June 17, 2026"
    static func mediumDate(_ isoDay: String) -> String {
        guard let d = parseISODay(isoDay) else { return isoDay }
        return mediumF.string(from: d)
    }

}
