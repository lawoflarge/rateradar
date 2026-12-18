import XCTest
@testable import RateRadar

final class ReviewGateTests: XCTestCase {
    private let start = ContinuousClock.Instant.now
    private let meeting = Meeting(id: "FED-2027-01-27", bankCode: .fed, meetingDate: "2027-01-27", status: .scheduled)
    private var detail: Route { .meeting(meeting.id) }
    private var quote: MeetingProbabilities {
        MeetingProbabilities(meeting: meeting, outcomes: [
            Outcome(id: "hold", label: "Hold", deltaBps: 0, probability: 1, postMeetingRate: 4.125)
        ], snapshotAt: "2026-12-18T15:00:00Z")
    }

    private func opened(from path: [Route] = [], notification: Bool = false, ad: Bool = false) -> ReviewGate {
        var gate = ReviewGate()
        if notification { gate.openedNotification(meeting.id) }
        XCTAssertFalse(gate.navigated(from: path, to: path + [detail], showedAd: ad, current: nil))
        return gate
    }

    private func back(_ gate: inout ReviewGate, to path: [Route] = [], after seconds: Int = 5) -> Bool {
        gate.navigated(from: path + [detail], to: path, showedAd: false, current: quote,
                       at: start.advanced(by: .seconds(seconds)))
    }

    func testReadCountsOnlyOnceOnReturnToTheDashboardOrFedList() {
        for path: [Route] in [[], [.fed]] {
            var gate = opened(from: path)
            gate.displayed(quote, at: start)
            XCTAssertTrue(back(&gate, to: path))
            XCTAssertFalse(back(&gate, to: path))
        }
    }

    func testLoadingTimeDoesNotCountTowardReading() {
        var gate = opened()
        gate.displayed(nil, at: start)
        gate.displayed(quote, at: start.advanced(by: .seconds(10)))
        XCTAssertFalse(back(&gate, after: 14))
    }

    func testLateForecastCanQualifyAfterFiveSecondsOfReading() {
        var gate = opened()
        gate.displayed(quote, at: start.advanced(by: .seconds(10)))
        XCTAssertTrue(back(&gate, after: 15))
    }

    func testEmptyAndExpiredForecastsDoNotCount() {
        let empty = MeetingProbabilities(meeting: meeting, outcomes: [], snapshotAt: quote.snapshotAt)
        var gate = opened()
        gate.displayed(empty, at: start)
        XCTAssertFalse(gate.navigated(from: [detail], to: [], showedAd: false, current: empty,
                                      at: start.advanced(by: .seconds(10))))
        gate = opened()
        gate.displayed(quote, at: start)
        XCTAssertFalse(gate.navigated(from: [detail], to: [], showedAd: false, current: nil,
                                      at: start.advanced(by: .seconds(10))))
    }

    func testInterruptionsResetReadingTime() {
        var gate = opened()
        gate.displayed(quote, at: start)
        gate.displayed(nil, at: start.advanced(by: .seconds(6)))
        gate.displayed(quote, at: start.advanced(by: .seconds(12)))
        XCTAssertFalse(back(&gate, after: 13))
    }

    func testNotificationAndAdVisitsDoNotCount() {
        for var gate in [opened(notification: true), opened(ad: true)] {
            gate.displayed(quote, at: start)
            XCTAssertFalse(back(&gate))
        }
    }

    func testNotificationForAlreadyOpenMeetingInvalidatesRead() {
        var gate = opened()
        gate.displayed(quote, at: start)
        gate.openedNotification(meeting.id)
        XCTAssertFalse(back(&gate))
    }

    func testReplacingTheForecastBeforeReturnDoesNotCount() {
        var gate = opened()
        gate.displayed(quote, at: start)
        let newer = MeetingProbabilities(meeting: meeting, outcomes: quote.outcomes, snapshotAt: "2026-12-18T16:00:00Z")
        XCTAssertFalse(gate.navigated(from: [detail], to: [], showedAd: false, current: newer,
                                      at: start.advanced(by: .seconds(10))))
    }

    func testOpeningAlertsOrReturningToAnotherDetailDoesNotCount() {
        var gate = opened()
        gate.displayed(quote, at: start)
        XCTAssertFalse(gate.navigated(from: [detail], to: [detail, .alerts], showedAd: false,
                                      current: quote, at: start.advanced(by: .seconds(10))))
        XCTAssertFalse(back(&gate))
        let path: [Route] = [.meeting("FED-2027-03-17")]
        gate = opened(from: path)
        gate.displayed(quote, at: start)
        XCTAssertFalse(back(&gate, to: path))
    }
}
