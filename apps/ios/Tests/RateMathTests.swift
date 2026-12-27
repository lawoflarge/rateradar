import XCTest
@testable import RateRadar

/// Unit tests for RateMath — the 1:1 port of apps/web/src/lib/movement.ts,
/// lib/scenario.ts and the MostLikelyPath / ImpliedRateCurve math.
final class RateMathTests: XCTestCase {
    // MARK: - Fixtures

    private func outcome(
        _ label: String, deltaBps: Int, probability: Double, rate: Double = 0
    ) -> Outcome {
        Outcome(
            id: "o-\(label)", label: label, deltaBps: deltaBps,
            probability: probability, postMeetingRate: rate
        )
    }

    private func snap(
        _ id: String, date: String, _ outcomes: [Outcome]
    ) -> MeetingProbabilities {
        MeetingProbabilities(
            meeting: Meeting(id: id, bankCode: .fed, meetingDate: date, status: .scheduled),
            outcomes: outcomes,
            snapshotAt: "2026-06-11T23:44:08+00:00"
        )
    }

    /// ISO point on a June 2026 day at midnight UTC.
    private func point(juneDay: Int, p: Double) -> ProbabilityPoint {
        ProbabilityPoint(
            snapshotAt: String(format: "2026-06-%02dT00:00:00+00:00", juneDay),
            probability: p
        )
    }

    private func series(
        _ label: String, deltaBps: Int = 0, _ points: [ProbabilityPoint]
    ) -> ProbabilitySeries {
        ProbabilitySeries(
            outcomeId: "o-\(label)", label: label, deltaBps: deltaBps, series: points
        )
    }

    // MARK: - expectedDeltaBps (Σ p·Δ)

    func testExpectedDeltaBpsIsProbabilityWeightedSum() {
        let s = snap("FED-2026-06-17", date: "2026-06-17", [
            outcome("-25bp", deltaBps: -25, probability: 0.2),
            outcome("Hold", deltaBps: 0, probability: 0.7),
            outcome("+25bp", deltaBps: 25, probability: 0.1),
        ])
        // 0.2·(-25) + 0.7·0 + 0.1·25 = -2.5
        XCTAssertEqual(RateMath.expectedDeltaBps(s), -2.5, accuracy: 1e-12)
    }

    func testExpectedDeltaBpsEmptyOutcomesIsZero() {
        XCTAssertEqual(RateMath.expectedDeltaBps(snap("X", date: "2026-06-17", [])), 0)
    }

    // MARK: - pathEntries (cumulative chaining)

    func testPathEntriesChainCumulativeExpectedDeltas() {
        let a = snap("A", date: "2026-06-17", [
            outcome("-25bp", deltaBps: -25, probability: 0.2),
            outcome("Hold", deltaBps: 0, probability: 0.8),
        ]) // expected -5
        let b = snap("B", date: "2026-07-29", [
            outcome("+25bp", deltaBps: 25, probability: 0.4),
            outcome("Hold", deltaBps: 0, probability: 0.6),
        ]) // expected +10
        let entries = RateMath.pathEntries([a, b])

        XCTAssertEqual(entries.count, 2)
        XCTAssertEqual(entries[0].expectedDelta, -5, accuracy: 1e-12)
        XCTAssertEqual(entries[0].cumulative, -5, accuracy: 1e-12)
        XCTAssertEqual(entries[1].expectedDelta, 10, accuracy: 1e-12)
        XCTAssertEqual(entries[1].cumulative, 5, accuracy: 1e-12) // -5 + 10
        XCTAssertEqual(entries[0].snapshot.meeting.id, "A")
        XCTAssertEqual(entries[1].snapshot.meeting.id, "B")
    }

    func testPathEntriesRespectMaxMeetings() {
        let hold = [outcome("Hold", deltaBps: 0, probability: 1)]
        let snaps = [
            snap("A", date: "2026-06-17", hold),
            snap("B", date: "2026-07-29", hold),
            snap("C", date: "2026-09-16", hold),
        ]
        XCTAssertEqual(RateMath.pathEntries(snaps, maxMeetings: 2).count, 2)
        XCTAssertEqual(RateMath.pathEntries(snaps).count, 3)
    }

    // MARK: - curvePoints (anchor + chaining)

    func testCurvePointsAnchorAndChainFromStartingRate() {
        let a = snap("A", date: "2026-06-17", [
            outcome("-25bp", deltaBps: -25, probability: 1, rate: 3.375),
        ]) // expected -25 bps
        let b = snap("B", date: "2026-07-29", [
            outcome("Hold", deltaBps: 0, probability: 0.5),
            outcome("+50bp", deltaBps: 50, probability: 0.5),
        ]) // expected +25 bps
        let points = RateMath.curvePoints([a, b], startingRate: 3.625)

        XCTAssertEqual(points.count, 3) // "Now" anchor + one per meeting
        XCTAssertEqual(points[0].label, String(localized: "Now"))
        XCTAssertEqual(points[0].fullLabel, String(localized: "Now"))
        XCTAssertEqual(points[0].rate, 3.625, accuracy: 1e-12)

        XCTAssertEqual(points[1].label, RateMath.shortDate("2026-06-17"))
        XCTAssertEqual(points[1].fullLabel, RateMath.weekdayShortDate("2026-06-17"))
        XCTAssertEqual(points[1].rate, 3.375, accuracy: 1e-12) // 3.625 - 25/100

        XCTAssertEqual(points[2].label, RateMath.shortDate("2026-07-29"))
        XCTAssertEqual(points[2].fullLabel, RateMath.weekdayShortDate("2026-07-29"))
        XCTAssertEqual(points[2].rate, 3.625, accuracy: 1e-12) // chained off points[1]
    }

    func testCurvePointsCustomAnchorLabel() {
        let points = RateMath.curvePoints([], startingRate: 2.0, anchorLabel: "Jun 17: Hold")
        XCTAssertEqual(points.count, 1)
        XCTAssertEqual(points[0].label, "Jun 17: Hold")
        XCTAssertEqual(points[0].rate, 2.0, accuracy: 1e-12)
    }

    // MARK: - buildConditional (lib/scenario.ts)

    private var conditionalFixture: [MeetingProbabilities] {
        [
            snap("A", date: "2026-06-17", [
                outcome("-25bp", deltaBps: -25, probability: 0.3, rate: 3.375),
                outcome("Hold", deltaBps: 0, probability: 0.7, rate: 3.625),
            ]),
            snap("B", date: "2026-07-29", [
                outcome("Hold", deltaBps: 0, probability: 1, rate: 3.625),
            ]),
            snap("C", date: "2026-09-16", [
                outcome("Hold", deltaBps: 0, probability: 1, rate: 3.625),
            ]),
        ]
    }

    func testBuildConditionalFound() throws {
        let scenario = try XCTUnwrap(RateMath.buildConditional(
            snapshots: conditionalFixture, meetingId: "A", outcomeId: "o--25bp"
        ))
        XCTAssertEqual(scenario.startingRate, 3.375, accuracy: 1e-12)
        XCTAssertEqual(scenario.after.map(\.meeting.id), ["B", "C"])
        XCTAssertEqual(scenario.anchorLabel, String(localized: "\(RateMath.shortDate("2026-06-17")): \(RateDisplay.outcome("-25bp"))"))
    }

    func testBuildConditionalMeetingOrOutcomeNotFoundIsNil() {
        XCTAssertNil(RateMath.buildConditional(
            snapshots: conditionalFixture, meetingId: "ZZZ", outcomeId: "o--25bp"
        ))
        XCTAssertNil(RateMath.buildConditional(
            snapshots: conditionalFixture, meetingId: "A", outcomeId: "o-+50bp"
        ))
    }

    func testBuildConditionalLastMeetingIsNil() {
        // No meetings after the conditioned one → no scenario.
        XCTAssertNil(RateMath.buildConditional(
            snapshots: conditionalFixture, meetingId: "C", outcomeId: "o-Hold"
        ))
    }

    // MARK: - computeMovements (lib/movement.ts baseline picking)

    func testComputeMovementsPicksLatestPointOnOrBeforeCutoff() throws {
        // Latest Jun 10, window 7d → cutoff Jun 3; only Jun 1 is on/before it.
        // Input deliberately unsorted: pickBaseline sorts by snapshot_at.
        let history = [series("Hold", [
            point(juneDay: 5, p: 0.40),
            point(juneDay: 1, p: 0.30),
            point(juneDay: 10, p: 0.50),
        ])]
        let movements = try XCTUnwrap(RateMath.computeMovements(history: history))

        let hold = try XCTUnwrap(movements.byLabel["Hold"])
        XCTAssertEqual(hold.deltaPp, 20.0, accuracy: 1e-9) // (0.50 - 0.30) · 100
        XCTAssertEqual(hold.baselineProbability, 0.30, accuracy: 1e-12)
        XCTAssertEqual(hold.windowDays, 9) // Jun 1 → Jun 10
        XCTAssertEqual(movements.windowDays, 9)
    }

    func testComputeMovementsPointExactlyAtCutoffIsBaseline() throws {
        // Cutoff Jun 3 exactly — "on or before" includes it.
        let history = [series("Hold", [
            point(juneDay: 3, p: 0.25),
            point(juneDay: 10, p: 0.45),
        ])]
        let hold = try XCTUnwrap(
            RateMath.computeMovements(history: history)?.byLabel["Hold"]
        )
        XCTAssertEqual(hold.baselineProbability, 0.25, accuracy: 1e-12)
        XCTAssertEqual(hold.deltaPp, 20.0, accuracy: 1e-9)
        XCTAssertEqual(hold.windowDays, 7)
    }

    func testComputeMovementsFallsBackToOldestPointInsideWindow() throws {
        // Nothing on/before the cutoff → baseline is the oldest point.
        let history = [series("Hold", [
            point(juneDay: 8, p: 0.20),
            point(juneDay: 10, p: 0.30),
        ])]
        let movements = try XCTUnwrap(RateMath.computeMovements(history: history))
        let hold = try XCTUnwrap(movements.byLabel["Hold"])
        XCTAssertEqual(hold.baselineProbability, 0.20, accuracy: 1e-12)
        XCTAssertEqual(hold.deltaPp, 10.0, accuracy: 1e-9)
        XCTAssertEqual(hold.windowDays, 2) // clamped to available data
        XCTAssertEqual(movements.windowDays, 2)
    }

    func testComputeMovementsSinglePointIsFlatWithRequestedWindow() throws {
        let history = [series("Hold", [point(juneDay: 10, p: 0.40)])]
        let movements = try XCTUnwrap(RateMath.computeMovements(history: history))
        let hold = try XCTUnwrap(movements.byLabel["Hold"])
        XCTAssertEqual(hold.deltaPp, 0, accuracy: 1e-12)
        XCTAssertEqual(hold.windowDays, 0)
        // maxActualWindow is 0 → falls back to the requested window (7).
        XCTAssertEqual(movements.windowDays, 7)
    }

    func testComputeMovementsKeysByLabelAndTakesMaxWindow() throws {
        let history = [
            series("Hold", [point(juneDay: 1, p: 0.6), point(juneDay: 10, p: 0.5)]),
            series("-25bp", deltaBps: -25, [point(juneDay: 8, p: 0.1), point(juneDay: 10, p: 0.2)]),
        ]
        let movements = try XCTUnwrap(RateMath.computeMovements(history: history))
        XCTAssertEqual(Set(movements.byLabel.keys), ["Hold", "-25bp"])
        XCTAssertEqual(movements.byLabel["Hold"]?.deltaPp ?? 0, -10.0, accuracy: 1e-9)
        XCTAssertEqual(movements.byLabel["-25bp"]?.deltaPp ?? 0, 10.0, accuracy: 1e-9)
        XCTAssertEqual(movements.windowDays, 9) // max(9, 2)
    }

    func testComputeMovementsNilOrEmptyHistoryIsNil() {
        XCTAssertNil(RateMath.computeMovements(history: nil))
        XCTAssertNil(RateMath.computeMovements(history: []))
        XCTAssertNil(RateMath.computeMovements(history: [series("Hold", [])]))
    }

    // MARK: - formatDelta (lib/movement.ts rounding)

    func testFormatDeltaRoundsToOneDecimal() {
        let up = RateMath.formatDelta(4.24)
        XCTAssertEqual(up.sign, .up)
        XCTAssertEqual(up.label, "+4.2pp")

        let down = RateMath.formatDelta(-3.14)
        XCTAssertEqual(down.sign, .down)
        XCTAssertEqual(down.label, "-3.1pp")
    }

    func testFormatDeltaFlatWhenRoundedToZero() {
        XCTAssertEqual(RateMath.formatDelta(0).sign, .flat)
        XCTAssertEqual(RateMath.formatDelta(0).label, "0.0pp")
        XCTAssertEqual(RateMath.formatDelta(0.04).sign, .flat)
        XCTAssertEqual(RateMath.formatDelta(-0.04).sign, .flat)
        XCTAssertEqual(RateMath.formatDelta(-0.04).label, "0.0pp")
    }

    func testFormatDeltaSmallButNonZeroKeepsSign() {
        let up = RateMath.formatDelta(0.06)
        XCTAssertEqual(up.sign, .up)
        XCTAssertEqual(up.label, "+0.1pp")

        let down = RateMath.formatDelta(-0.06)
        XCTAssertEqual(down.sign, .down)
        XCTAssertEqual(down.label, "-0.1pp")
    }
}

final class PolicyCalendarTests: XCTestCase {
    private func instant(_ timestamp: String) -> Date {
        ISO8601DateFormatter().date(from: timestamp)!
    }

    private func fixture(
        _ day: String, at timestamp: String,
        bank: BankCode = .fed, rate: Double = 4.125, probability: Double = 1,
        hike: Double = 0, sourceDate: String? = "2026-12-18"
    ) -> MeetingProbabilities {
        let id = "\(bank.rawValue)-\(day)"
        let rows = [-50, -25, 0, 25, 50].map { (delta: Int) -> Outcome in
            let label = delta == 0 ? "Hold" : delta > 0 ? "+\(delta)bp" : "\(delta)bp"
            return Outcome(
                id: "\(id)-\(delta)", label: label,
                deltaBps: delta, probability: delta == 0 ? probability : delta == 25 ? hike : 0,
                postMeetingRate: rate + Double(delta) / 100
            )
        }
        return MeetingProbabilities(
            meeting: Meeting(id: id, bankCode: bank, meetingDate: day, status: .scheduled),
            outcomes: rows, snapshotAt: timestamp, sourceDate: sourceDate
        )
    }

    private func validated(
        _ records: [MeetingProbabilities], now: Date, source: String = "json_snapshots",
        timestamp: String? = nil, ok: Bool = true
    ) -> [MeetingProbabilities] {
        let stamp = timestamp ?? records.first?.snapshotAt ?? ""
        let status = APIStatus(
            ok: ok, dataSource: source,
            snapshots: .init(fed: .init(at: stamp, version: nil), ecb: nil),
            latestSnapshotAt: stamp
        )
        return MeetingProbabilitiesResponse(data: records, bank: .fed)
            .currentFedForecast(status: status, now: now)
    }

    func testCalendarStaysAvailableWithoutForecasts() throws {
        let now = instant("2026-12-18T00:01:00Z")
        XCTAssertTrue(validated([], now: now).isEmpty)
        let fed = DecisionCalendar.upcoming(.fed, at: now)
        let ecb = DecisionCalendar.upcoming(.ecb, at: now)
        XCTAssertEqual(fed.map(\.meetingDate), [
            "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09",
            "2027-07-28", "2027-09-15", "2027-11-17",
        ])
        XCTAssertEqual(ecb.prefix(8).map(\.meetingDate), [
            "2027-02-04", "2027-03-18", "2027-04-29", "2027-06-10",
            "2027-07-22", "2027-09-09", "2027-10-28", "2027-12-16",
        ])
        XCTAssertEqual(ecb.last?.meetingDate, "2028-12-07")
        XCTAssertTrue(DecisionCalendar.upcoming(.fed, at: instant("2027-11-17T19:00:00Z")).isEmpty)
        XCTAssertTrue(DecisionCalendar.upcoming(.ecb, at: instant("2028-12-07T13:15:00Z")).isEmpty)
    }

    func testOfficialClocksAndBerlinMidnight() {
        let first = instant("2026-12-19T13:00:00Z")
        let fed = DecisionCalendar.upcoming(.fed, at: first)
        let ecb = DecisionCalendar.upcoming(.ecb, at: first)
        XCTAssertEqual(fed[0].release, instant("2027-01-27T19:00:00Z"))
        XCTAssertEqual(fed[1].release, instant("2027-03-17T18:00:00Z"))
        XCTAssertEqual(fed[2].release, instant("2027-04-28T18:00:00Z"))
        XCTAssertEqual(ecb[0].release, instant("2027-02-04T13:15:00Z"))
        XCTAssertEqual(ecb[2].release, instant("2027-04-29T12:15:00Z"))
        XCTAssertEqual(RateMath.berlinTime(fed[1].release!), "19:00")
        XCTAssertEqual(RateMath.berlinTime(fed[2].release!), "20:00")
        XCTAssertEqual(RateMath.berlinDay(instant("2027-03-28T22:03:00Z")), "2027-03-29")
        XCTAssertEqual(RateMath.daysUntil("2027-03-29", now: instant("2027-03-27T23:01:00Z")), 1)
        XCTAssertEqual(RateMath.daysUntil("2027-11-01", now: instant("2027-10-30T22:01:00Z")), 1)
        XCTAssertEqual(RateMath.daysUntil("2027-01-27", now: instant("2027-01-26T23:01:00Z")), 0)
        XCTAssertNil(RateMath.parseISODay("2027-02-30"))
        XCTAssertNil(RateMath.parseISODay("2027-03-1"))
    }

    func testPublishedReferenceRatesStopAtNextAnnouncement() {
        XCTAssertNil(RateMath.publishedRate(.fed, at: instant("2026-12-10T04:59:59Z")))
        XCTAssertEqual(RateMath.publishedRate(.fed, at: instant("2026-12-10T05:00:00Z")), 4.125)
        XCTAssertEqual(RateMath.publishedRate(.fed, at: instant("2026-12-19T12:00:00Z")), 4.125)
        XCTAssertNil(RateMath.publishedRate(.fed, at: instant("2027-01-27T19:00:00Z")))
        XCTAssertEqual(RateMath.publishedRate(.ecb, at: instant("2026-12-22T22:59:59Z")), 2.50)
        XCTAssertEqual(RateMath.publishedRate(.ecb, at: instant("2026-12-22T23:00:00Z")), 2.75)
        XCTAssertNil(RateMath.publishedRate(.ecb, at: instant("2027-02-04T13:15:00Z")))
    }

    func testIncompleteAndUnverifiedForecastsStayHidden() {
        let now = instant("2026-12-19T00:00:00Z")
        let stamp = "2026-12-18T20:00:00.123+00:00"
        let first = fixture("2027-01-27", at: stamp)
        let march = fixture("2027-03-17", at: stamp)
        let april = fixture("2027-04-28", at: stamp)
        XCTAssertEqual(validated([first, march], now: now), [first, march])
        XCTAssertTrue(validated([first], now: now, source: "mock").isEmpty)
        XCTAssertTrue(validated([first], now: now, ok: false).isEmpty)
        XCTAssertTrue(validated([first], now: now, timestamp: "2026-12-18T21:00:00Z").isEmpty)
        XCTAssertTrue(validated([first, april], now: now).isEmpty)
        XCTAssertTrue(validated([first, first], now: now).isEmpty)
        XCTAssertTrue(validated([march], now: now).isEmpty)
        XCTAssertTrue(validated([fixture("2027-01-27", at: stamp, probability: 0.9)], now: now).isEmpty)
        XCTAssertTrue(validated([fixture("2027-01-27", at: stamp, bank: .ecb)], now: now).isEmpty)
        XCTAssertTrue(validated([fixture("2027-01-27", at: stamp, rate: 3.625)], now: now).isEmpty)
        XCTAssertTrue(validated([fixture("2027-01-27", at: "2026-12-15T00:00:00Z")], now: now).isEmpty)
        XCTAssertTrue(validated([fixture("2027-01-27", at: "2026-12-19T00:01:00Z")], now: now).isEmpty)
        XCTAssertTrue(validated([fixture("2027-01-27", at: "2026-12-18T20:00:00")], now: now).isEmpty)
    }

    func testFreshCaptureCannotReplaceMissingQuoteSession() {
        let stamp = "2026-12-18T20:00:00Z"
        let now = instant(stamp)
        let valid = fixture("2027-01-27", at: stamp)
        let undated = fixture("2027-01-27", at: stamp, sourceDate: nil)
        let missingLater = fixture("2027-03-17", at: stamp, sourceDate: nil)
        XCTAssertEqual(validated([valid], now: now), [valid])
        XCTAssertNil(undated.expiration)
        XCTAssertTrue(validated([undated], now: now).isEmpty)
        XCTAssertTrue(validated([undated], now: now, source: "supabase").isEmpty)
        XCTAssertTrue(validated([valid, missingLater], now: now).isEmpty)
    }

    func testEveryHoldFollowsThePreviousExpectedRateWithinRounding() {
        let stamp = "2026-12-18T20:00:00Z"
        let now = instant(stamp)
        let first = fixture("2027-01-27", at: stamp, probability: 0.6, hike: 0.4)
        let march = fixture("2027-03-17", at: stamp, rate: 4.225, probability: 0.8, hike: 0.2)
        let april = fixture("2027-04-28", at: stamp, rate: 4.275)
        XCTAssertEqual(validated([first, march, april], now: now), [first, march, april])
        for rate in [4.2248, 4.2252] {
            let rounded = fixture("2027-03-17", at: stamp, rate: rate)
            XCTAssertEqual(validated([first, rounded], now: now), [first, rounded])
        }
        for rate in [4.125, 4.22479, 4.22521] {
            let broken = fixture("2027-03-17", at: stamp, rate: rate)
            XCTAssertTrue(validated([first, broken], now: now).isEmpty)
        }
        let wrongThird = fixture("2027-04-28", at: stamp, rate: 4.225)
        XCTAssertTrue(validated([first, march, wrongThird], now: now).isEmpty)
        let wrongFirst = fixture("2027-01-27", at: stamp, rate: 4.1251)
        XCTAssertTrue(validated([wrongFirst], now: now).isEmpty)
    }

    func testSourceSessionMustMatchAndExpireAtNewYorkMidnight() {
        let stamp = "2026-12-17T20:00:00Z"
        var next = fixture("2027-01-27", at: stamp)
        var march = fixture("2027-03-17", at: stamp)
        next.sourceDate = "2026-12-15"
        march.sourceDate = "2026-12-15"
        let midnight = instant("2026-12-20T05:00:00Z")
        XCTAssertEqual(validated([next, march], now: midnight.addingTimeInterval(-1)), [next, march])
        XCTAssertTrue(validated([next, march], now: midnight).isEmpty)
        march.sourceDate = "2026-12-16"
        XCTAssertTrue(validated([next, march], now: midnight.addingTimeInterval(-1)).isEmpty)
        next.sourceDate = "2026-12-18"
        XCTAssertTrue(validated([next], now: midnight).isEmpty)
        next.sourceDate = "2026-12-32"
        XCTAssertTrue(validated([next], now: midnight).isEmpty)
    }

    func testSourceSessionMustBeAfterPreviousDecisionDay() {
        var march = fixture("2027-03-17", at: "2027-01-28T15:00:00Z")
        let now = instant("2027-01-28T15:05:00Z")
        march.sourceDate = "2027-01-27"
        XCTAssertTrue(validated([march], now: now).isEmpty)
        march.sourceDate = "2027-01-28"
        XCTAssertEqual(validated([march], now: now), [march])
    }

    func testHistoryKeepsOnlyValidPointsBeforeDecisionInAbsoluteOrder() throws {
        let meeting = try XCTUnwrap(DecisionCalendar.meeting(id: "FED-2027-01-27"))
        let now = instant("2027-01-28T12:00:00Z")
        let first = ProbabilityPoint(snapshotAt: "2027-01-27T18:14:00Z", probability: 0.4)
        let second = ProbabilityPoint(snapshotAt: "2027-01-27T13:59:59-05:00", probability: 0.6)
        let data = ProbabilitySeries(outcomeId: "hold", label: "Hold", deltaBps: 0, series: [
            second, first,
            .init(snapshotAt: "2027-01-27T19:00:00Z", probability: 0.8),
            .init(snapshotAt: "2027-01-27T18:50:00Z", probability: 1.1),
            .init(snapshotAt: "2026-11-15T12:00:00Z", probability: 0.7),
            .init(snapshotAt: "invalid date", probability: 0.9),
        ])
        let history = ProbabilitySeriesResponse(data: [data], windowDays: 60)
        XCTAssertEqual(history.history(for: meeting, now: now).first?.series, [first, second])
        XCTAssertEqual(history.history(for: meeting, now: first.date!).first?.series, [first])
        XCTAssertTrue(ProbabilitySeriesResponse(data: [data, data], windowDays: 60)
            .history(for: meeting, now: now).isEmpty)
        let ecb = try XCTUnwrap(DecisionCalendar.meeting(id: "ECB-2027-02-04"))
        XCTAssertTrue(history.history(for: ecb, now: now).isEmpty)
    }

    func testCalendarDayComparisonAfterSpringClockChange() throws {
        let data = ProbabilitySeries(outcomeId: "hold", label: "Hold", deltaBps: 0, series: [
            .init(snapshotAt: "2027-03-19T11:00:00Z", probability: 0.3),
            .init(snapshotAt: "2027-03-22T11:00:00Z", probability: 0.5),
            .init(snapshotAt: "2027-03-29T10:00:00Z", probability: 0.6),
        ])
        let move = try XCTUnwrap(RateMath.computeMovements(history: [data])?.byLabel["Hold"])
        XCTAssertEqual(move.windowDays, 7)
        XCTAssertEqual(move.deltaPp, 10, accuracy: 0.01)
        XCTAssertEqual(RateMath.berlinISOTime(instant("2027-03-22T11:00:00Z")), "2027-03-22T12:00:00.000+01:00")
        XCTAssertEqual(RateMath.berlinISOTime(instant("2027-03-29T10:00:00Z")), "2027-03-29T12:00:00.000+02:00")
    }

    func testTimestampParserRejectsMalformedDates() {
        XCTAssertNil(RateMath.parseTimestamp("2027-02-29T18:00:00Z"))
        XCTAssertNil(RateMath.parseTimestamp("2027-01-27T18:45:00Zjunk"))
        XCTAssertNil(RateMath.parseTimestamp("2027-01-27T18:45:00"))
        XCTAssertEqual(RateMath.parseTimestamp("2027-01-27T13:00:00-05:00"), instant("2027-01-27T18:00:00Z"))
    }

    func testWholeChainExpiresAtDecision() {
        let stamp = "2027-01-27T18:58:00Z"
        let jan = fixture("2027-01-27", at: stamp, sourceDate: "2027-01-26")
        let mar = fixture("2027-03-17", at: stamp, sourceDate: "2027-01-26")
        let now = instant("2027-01-27T19:00:00Z")
        XCTAssertEqual(validated([jan, mar], now: now.addingTimeInterval(-1)), [jan, mar])
        XCTAssertTrue(validated([jan, mar], now: now).isEmpty)
        XCTAssertTrue(validated([mar], now: now).isEmpty)
        let fresh = fixture("2027-03-17", at: "2027-01-28T15:00:00Z", sourceDate: "2027-01-28")
        XCTAssertEqual(validated([fresh], now: instant("2027-01-28T15:00:02Z")), [fresh])
    }
}
