import Foundation
import Observation

@MainActor
@Observable
final class AppDataStore {
    private(set) var now: Date
    private(set) var hasLoaded = false
    private(set) var isLoading = false
    private(set) var version: String?

    private let api: APIClient
    private let clock: @Sendable () -> Date
    private var forecast: [MeetingProbabilities] = []
    private var expiresAt = Date.distantPast
    private var lastAttempt: Date?
    private var histories: [String: (at: Date, series: [ProbabilitySeries])] = [:]
    private var knownMeetings: [String: Meeting] = [:]

    init(api: APIClient = .shared, clock: @escaping @Sendable () -> Date = { Date() }) {
        self.api = api
        self.clock = clock
        self.now = clock()
    }

    var fed: [MeetingProbabilities] {
        let current = clock()
        guard max(now, current) < expiresAt, let lastAttempt, current >= lastAttempt else { return [] }
        return forecast
    }
    var all: [MeetingProbabilities] { fed }

    func meeting(id: String) -> MeetingProbabilities? {
        fed.first { $0.id == id || "FED-\($0.meeting.meetingDate)" == id }
    }

    func calendarEntry(id: String) -> Meeting? {
        knownMeetings[id] ?? DecisionCalendar.meeting(id: id)
    }

    /// Re-evaluate the entire chain on a decision, source expiry or Berlin midnight.
    /// No polling or network traffic is needed to expire a quote.
    func nextBoundary() -> Date {
        let tomorrow = RateMath.berlin.date(byAdding: .day, value: 1, to: RateMath.berlin.startOfDay(for: now))!
        let decision = BankCode.allCases.compactMap { DecisionCalendar.upcoming($0, at: now).first?.release }.min()
        return min(tomorrow, decision ?? .distantFuture, expiresAt > now ? expiresAt : .distantFuture)
    }

    func refreshClock() {
        now = clock()
        guard !forecast.isEmpty, now >= expiresAt || now < (lastAttempt ?? now) else { return }
        forecast = []
        version = nil
        expiresAt = .distantPast
        lastAttempt = nil
    }

    func resume() async {
        refreshClock()
        if let lastAttempt, (0..<300).contains(now.timeIntervalSince(lastAttempt)) { return }
        await loadAll()
    }

    func loadAll() async {
        guard !isLoading else { return }
        isLoading = true
        defer {
            lastAttempt = clock()
            refreshClock()
            isLoading = false
            hasLoaded = true
        }
        do {
            let result = try await api.fedForecast(clock: clock)
            forecast = result.rows
            version = result.version
            expiresAt = forecast.compactMap(\.expiration).min() ?? .distantPast
            for row in forecast { knownMeetings[row.id] = row.meeting }
        } catch {
            forecast = []
            version = nil
            expiresAt = .distantPast
        }
        histories.removeAll()
    }

    func history(meetingId: String, windowDays: Int = 60) async -> [ProbabilitySeries] {
        guard let meeting = calendarEntry(id: meetingId), meeting.bankCode == .fed else { return [] }
        let key = "\(meetingId)#\(windowDays)"
        if let cached = histories[key], (0..<300).contains(clock().timeIntervalSince(cached.at)) {
            return cached.series
        }
        let series = (try? await api.getHistory(meeting: meeting, windowDays: windowDays)) ?? []
        if !series.isEmpty { histories[key] = (clock(), series) }
        return series
    }
}
