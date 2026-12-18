import Foundation

/// One visit to an explicitly opened meeting. AppDataStore supplies only current forecasts.
struct ReviewGate {
    private(set) var meetingID: String?
    private var notificationID: String?
    private var reading: (snapshot: MeetingProbabilities, start: ContinuousClock.Instant)?

    static func isList(_ path: [Route]) -> Bool {
        path.isEmpty || path.last == .fed
    }

    mutating func openedNotification(_ id: String) {
        self = ReviewGate()
        notificationID = id
    }

    /// Start the clock when data actually appears. Backgrounding, loading or consent clears it.
    mutating func displayed(_ snapshot: MeetingProbabilities?, at now: ContinuousClock.Instant = .now) {
        guard meetingID != nil, let snapshot, snapshot.topOutcome != nil else {
            reading = nil
            return
        }
        reading = (snapshot, now)
    }

    /// Only a pop to a list can complete a read. Never carry it over to another route.
    mutating func navigated(
        from old: [Route], to new: [Route], showedAd: Bool,
        current: MeetingProbabilities?, at now: ContinuousClock.Instant = .now
    ) -> Bool {
        let previous = self
        self = ReviewGate()
        guard !showedAd else { return false }
        if new.count > old.count, case .meeting(let id) = new.last, id != previous.notificationID {
            meetingID = id
            return false
        }
        guard new.count < old.count, old.starts(with: new), Self.isList(new),
              case .meeting(let id) = old.last, id == previous.meetingID,
              let reading = previous.reading, reading.snapshot == current else { return false }
        return reading.start.duration(to: now) >= .seconds(5)
    }
}
