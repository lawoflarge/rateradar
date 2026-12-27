import XCTest
@testable import RateRadar

final class AlertEngineTests: XCTestCase {

    private func snap(_ label: String, _ p: Double) -> AlertEngine.OutcomeSnapshot {
        .init(meetingId: "m1", topLabel: label, topProbability: p)
    }

    // MARK: pct / signedPP

    func testPctRoundsAndClamps() {
        XCTAssertEqual(AlertEngine.pct(0.0), 0)
        XCTAssertEqual(AlertEngine.pct(0.726), 73)
        XCTAssertEqual(AlertEngine.pct(1.0), 100)
        XCTAssertEqual(AlertEngine.pct(1.4), 100)   // clamped
        XCTAssertEqual(AlertEngine.pct(-0.2), 0)    // clamped
    }

    func testSignedPPHasNoDashAndKeepsSign() {
        XCTAssertEqual(AlertEngine.signedPP(12), "+12")
        XCTAssertEqual(AlertEngine.signedPP(-9.4), "-9")
        XCTAssertEqual(AlertEngine.signedPP(0), "+0")
    }

    // MARK: detectShift

    func testNoBaselineNeverAlerts() {
        XCTAssertNil(AlertEngine.detectShift(
            bankShort: "Fed", previous: nil,
            currentTopLabel: "Cut 25 bps", currentTopProbability: 0.6, meetingId: "m1"
        ))
    }

    func testSmallMoveBelowThresholdDoesNotAlert() {
        let alert = AlertEngine.detectShift(
            bankShort: "Fed", previous: snap("Hold", 0.60),
            currentTopLabel: "Hold", currentTopProbability: 0.66, meetingId: "m1"
        )
        XCTAssertNil(alert) // +6pp < 8pp default and no flip
    }

    func testLargeMoveAlerts() {
        let alert = AlertEngine.detectShift(
            bankShort: "Fed", previous: snap("Hold", 0.60),
            currentTopLabel: "Hold", currentTopProbability: 0.74, meetingId: "m1"
        )
        XCTAssertNotNil(alert)
        XCTAssertTrue(alert!.body.contains(RateDisplay.probability(0.74)))
        XCTAssertTrue(alert!.body.contains("+14"))
        XCTAssertEqual(alert!.title, String(localized: "\(BankCode.fed.shortName) odds moved sharply"))
    }

    func testFlipAlwaysAlertsEvenIfSmallMove() {
        let alert = AlertEngine.detectShift(
            bankShort: BankCode.ecb.shortName, previous: snap("Hold", 0.50),
            currentTopLabel: "Cut 25 bps", currentTopProbability: 0.51, meetingId: "m1"
        )
        XCTAssertNotNil(alert)
        XCTAssertEqual(alert!.title, String(localized: "\(BankCode.ecb.shortName) odds flipped"))
        XCTAssertTrue(alert!.body.contains("Cut 25 bps"))
        XCTAssertTrue(alert!.body.contains(RateDisplay.probability(0.51)))
    }

    func testThresholdIsConfigurable() {
        XCTAssertNil(AlertEngine.detectShift(
            bankShort: "Fed", previous: snap("Hold", 0.60),
            currentTopLabel: "Hold", currentTopProbability: 0.69,
            meetingId: "m1", thresholdPP: 12
        )) // +9pp < custom 12pp
        XCTAssertNotNil(AlertEngine.detectShift(
            bankShort: "Fed", previous: snap("Hold", 0.60),
            currentTopLabel: "Hold", currentTopProbability: 0.69,
            meetingId: "m1", thresholdPP: 8
        )) // +9pp >= 8pp
    }

    func testCopyHasNoDashCharacters() {
        let alert = AlertEngine.detectShift(
            bankShort: "Fed", previous: snap("Hold", 0.40),
            currentTopLabel: "Cut 25 bps", currentTopProbability: 0.62, meetingId: "m1"
        )!
        for s in [alert.title, alert.body] {
            XCTAssertFalse(s.contains("\u{2014}"), "em dash in copy")
            XCTAssertFalse(s.contains("\u{2013}"), "en dash in copy")
            XCTAssertFalse(s.contains(" - "), "spaced hyphen dash in copy")
        }
    }

    // MARK: reminderContent

    func testFedReminderUsesBerlinDuringDSTGapAndCarriesNoStalePrices() throws {
        let meeting = try XCTUnwrap(DecisionCalendar.meeting(id: "FED-2027-03-17"))
        let now = try XCTUnwrap(RateMath.parseISODay("2027-03-16"))
        let c = try XCTUnwrap(AlertEngine.reminderContent(meeting: meeting, kind: .dayBefore))
        XCTAssertEqual(c.title, String(localized: "\(BankCode.fed.shortName) decides tomorrow"))
        XCTAssertTrue(c.body.contains("19:00"))
        XCTAssertTrue(c.body.contains(RateMath.berlinTimestamp(try XCTUnwrap(meeting.release))))
        XCTAssertFalse(c.body.contains("%"))
        let fire = try XCTUnwrap(AlertEngine.reminderComponents(for: meeting, kind: .dayBefore, now: now))
        XCTAssertEqual(fire.timeZone?.identifier, "Europe/Berlin")
        XCTAssertEqual(fire.date, RateMath.parseTimestamp("2027-03-16T17:00:00Z"))
        let past = try XCTUnwrap(fire.date)
        XCTAssertNil(AlertEngine.reminderComponents(for: meeting, kind: .dayBefore, now: past))
    }

    func testECBReminderUsesBerlinDuringSummer() throws {
        let meeting = try XCTUnwrap(DecisionCalendar.meeting(id: "ECB-2027-06-10"))
        let c = try XCTUnwrap(AlertEngine.reminderContent(meeting: meeting, kind: .meetingDay))
        XCTAssertEqual(c.title, String(localized: "\(BankCode.ecb.shortName) decides today"))
        XCTAssertTrue(c.body.contains("14:15"))
        XCTAssertTrue(c.body.contains(RateMath.berlinTimestamp(try XCTUnwrap(meeting.release))))
        XCTAssertFalse(c.body.contains("%"))
        let now = try XCTUnwrap(RateMath.parseISODay("2027-06-09"))
        let fire = try XCTUnwrap(AlertEngine.reminderComponents(for: meeting, kind: .meetingDay, now: now))
        XCTAssertEqual(fire.date, RateMath.parseTimestamp("2027-06-10T06:00:00Z"))
    }

    func testAlertBaselineMustBeEarlierAndUnexpired() throws {
        let captured = try XCTUnwrap(RateMath.parseTimestamp("2027-01-27T18:00:00Z"))
        let release = try XCTUnwrap(RateMath.parseTimestamp("2027-01-27T19:00:00Z"))
        let before = release.addingTimeInterval(-1)
        var snapshot = snap("Hold", 0.6)
        XCTAssertFalse(snapshot.isUsable(at: before, before: before))
        snapshot.capturedAt = captured
        snapshot.expiresAt = release
        XCTAssertTrue(snapshot.isUsable(at: before, before: before))
        XCTAssertFalse(snapshot.isUsable(at: before, before: captured))
        XCTAssertFalse(snapshot.isUsable(at: release, before: release))
    }
}
