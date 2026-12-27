import Foundation

enum BankCode: String, Codable, Hashable, CaseIterable {
    case fed = "FED"
    case ecb = "ECB"

    var displayName: String {
        switch self {
        case .fed: return String(localized: "Federal Reserve")
        case .ecb: return String(localized: "European Central Bank")
        }
    }

    var shortName: String {
        switch self {
        case .fed: return String(localized: "Fed")
        case .ecb: return String(localized: "ECB")
        }
    }
}

enum MeetingStatus: String, Codable {
    case scheduled
    case inProgress = "in_progress"
    case completed
    case cancelled
}

struct Meeting: Codable, Hashable, Identifiable {
    let id: String
    let bankCode: BankCode
    let meetingDate: String       // ISO date YYYY-MM-DD
    let status: MeetingStatus

    enum CodingKeys: String, CodingKey {
        case id
        case bankCode = "bank_code"
        case meetingDate = "meeting_date"
        case status
    }

    var date: Date? { RateMath.parseISODay(meetingDate) }

    var release: Date? {
        guard let day = date else { return nil }
        var components = RateMath.berlin.dateComponents([.year, .month, .day], from: day)
        components.hour = 14
        components.minute = bankCode == .fed ? 0 : 15
        return (bankCode == .fed ? RateMath.newYork : RateMath.berlin).date(from: components)
    }
}

struct Outcome: Codable, Hashable, Identifiable {
    let id: String
    let label: String
    let deltaBps: Int
    let probability: Double
    let postMeetingRate: Double

    enum CodingKeys: String, CodingKey {
        case id
        case label
        case deltaBps = "delta_bps"
        case probability
        case postMeetingRate = "post_meeting_rate"
    }
}

struct MeetingProbabilities: Codable, Hashable, Identifiable {
    let meeting: Meeting
    let outcomes: [Outcome]
    let snapshotAt: String
    var sourceDate: String? = nil

    var id: String { meeting.id }

    enum CodingKeys: String, CodingKey {
        case meeting
        case outcomes
        case snapshotAt = "snapshot_at"
        case sourceDate = "source_date"
    }

    var topOutcome: Outcome? {
        outcomes.max(by: { $0.probability < $1.probability })
    }
}

struct MeetingProbabilitiesResponse: Codable {
    let data: [MeetingProbabilities]
    let bank: BankCode?
}

/// Published decision dates remain available when neither market data nor a network is available.
/// Source dates stay in their bank's calendar. October 2027 is a Fed strategy meeting only.
enum DecisionCalendar {
    // https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm
    // https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html
    static let fed = entries(.fed, [
        "2026-01-28", "2026-03-18", "2026-04-29", "2026-06-17",
        "2026-07-29", "2026-09-16", "2026-10-28", "2026-12-09",
        "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09",
        "2027-07-28", "2027-09-15", "2027-11-17",
    ])
    static let ecb = entries(.ecb, [
        "2026-12-17", "2027-02-04", "2027-03-18", "2027-04-29", "2027-06-10",
        "2027-07-22", "2027-09-09", "2027-10-28", "2027-12-16",
        "2028-02-03", "2028-03-23", "2028-05-04", "2028-06-08",
        "2028-07-20", "2028-09-07", "2028-10-12", "2028-12-07",
    ])

    private static func entries(_ bank: BankCode, _ days: [String]) -> [Meeting] {
        days.map {
            Meeting(id: "\(bank.rawValue)-\($0)", bankCode: bank, meetingDate: $0, status: .scheduled)
        }
    }

    static func upcoming(_ bank: BankCode, at now: Date) -> [Meeting] {
        (bank == .fed ? fed : ecb).filter { ($0.release ?? .distantPast) > now }
    }

    static func previousFed(at now: Date) -> Meeting? {
        fed.last { ($0.release ?? .distantFuture) <= now }
    }

    static func meeting(id: String) -> Meeting? {
        (fed + ecb).first { $0.id == id }
    }
}

extension MeetingProbabilities {
    static let maxAge: TimeInterval = 4 * 86_400

    var anchor: Double? {
        outcomes.first { $0.deltaBps == 0 }?.postMeetingRate
    }

    var expiration: Date? {
        guard let captured = RateMath.parseTimestamp(snapshotAt),
              let decision = meeting.release else { return nil }
        let limit = min(captured.addingTimeInterval(Self.maxAge), decision)
        guard let sourceDate, let session = RateMath.newYorkDayStart(sourceDate),
              session <= captured,
              let expiry = RateMath.newYork.date(byAdding: .day, value: 5, to: session)
        else { return nil }
        return min(limit, expiry)
    }

    var hasCompleteOutcomes: Bool {
        guard let anchor, anchor.isFinite,
              outcomes.map(\.deltaBps).sorted() == [-50, -25, 0, 25, 50],
              Set(outcomes.map(\.id)).count == outcomes.count,
              abs(outcomes.reduce(0) { $0 + $1.probability } - 1) <= 0.00025
        else { return false }
        return outcomes.allSatisfy { outcome in
            let delta = outcome.deltaBps
            let label = delta == 0 ? "Hold" : delta > 0 ? "+\(delta)bp" : "\(delta)bp"
            return !outcome.id.isEmpty && outcome.label == label &&
                (0...1).contains(outcome.probability) &&
                abs(outcome.postMeetingRate - anchor - Double(delta) / 100) < 0.000001
        }
    }
}

extension MeetingProbabilitiesResponse {
    /// A later estimate depends on every earlier meeting in that same calculation.
    /// Drop the entire response if it cannot be tied to one current, verified run.
    func currentFedForecast(status: APIStatus, now: Date) -> [MeetingProbabilities] {
        guard bank == .fed, status.ok,
              status.dataSource == "json_snapshots" || status.dataSource == "supabase",
              let stamp = status.snapshots?.fed?.at,
              let captured = RateMath.parseTimestamp(stamp), captured <= now,
              let first = data.first, let session = first.sourceDate,
              Set(data.map(\.id)).count == data.count else { return [] }
        if let latest = status.latestSnapshotAt, RateMath.parseTimestamp(latest) != captured { return [] }
        let previous = DecisionCalendar.previousFed(at: now)
        if let previous, let release = previous.release,
           captured < release || session <= previous.meetingDate { return [] }
        if let published = RateMath.publishedRate(.fed, at: now), first.anchor != published { return [] }
        let days = DecisionCalendar.upcoming(.fed, at: now)
        guard data.count <= days.count else { return [] }
        var expectedHold: Double?
        for (row, day) in zip(data, days) {
            guard row.meeting.bankCode == .fed, row.meeting.status == .scheduled,
                  row.meeting.meetingDate == day.meetingDate,
                  row.id == day.id || UUID(uuidString: row.id) != nil,
                  row.hasCompleteOutcomes, let hold = row.anchor, row.sourceDate == session,
                  RateMath.parseTimestamp(row.snapshotAt) == captured,
                  let expiry = row.expiration, now < expiry else { return [] }
            // The pipeline rounds stored probabilities. Allow 0.0002 percentage
            // points, plus one floating-point step at the exact boundary.
            if let expectedHold, abs(hold - expectedHold) > 0.0002 + expectedHold.ulp { return [] }
            expectedHold = hold + RateMath.expectedDeltaBps(row) / 100
        }
        return data
    }
}
