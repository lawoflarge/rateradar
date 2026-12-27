import XCTest
@testable import RateRadar

final class LocalizationTests: XCTestCase {
    private let languages = ["en", "de", "es", "fr", "it", "nl"]

    /// Read the actual table. Bundle lookup alone can silently fall back to English.
    private func table(_ name: String, _ language: String) throws -> [String: String] {
        let url = Bundle.main.bundleURL
            .appendingPathComponent("\(language).lproj")
            .appendingPathComponent("\(name).strings")
        let data = try Data(contentsOf: url)
        return try XCTUnwrap(PropertyListSerialization.propertyList(from: data, format: nil) as? [String: String])
    }

    func testEveryLanguageShipsTheSameKeysAndPrivacyPrompt() throws {
        for name in ["Localizable", "Promotions", "InfoPlist"] {
            let english = try table(name, "en")
            XCTAssertFalse(english.isEmpty)
            for language in languages.dropFirst() {
                let translated = try table(name, language)
                XCTAssertEqual(Set(translated.keys), Set(english.keys), "\(name), \(language)")
                XCTAssertFalse(translated.values.contains { $0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty })
                if name == "InfoPlist" {
                    let prompt = "NSUserTrackingUsageDescription"
                    XCTAssertNotEqual(try XCTUnwrap(translated[prompt]), try XCTUnwrap(english[prompt]))
                }
            }
        }
    }

    func testArticleTranslationsKeepOriginalLinkDestinations() throws {
        func links(_ text: String) throws -> [String] {
            try AttributedString(markdown: text).runs.compactMap { $0.link?.absoluteString }.sorted()
        }
        let english = try table("Localizable", "en")
        let linked = english.filter { $0.value.contains("](") }
        XCTAssertFalse(linked.isEmpty)
        for language in languages.dropFirst() {
            let translated = try table("Localizable", language)
            for (key, original) in linked {
                let expected = try links(original)
                XCTAssertFalse(expected.isEmpty)
                XCTAssertEqual(try links(XCTUnwrap(translated[key])), expected, language)
            }
        }
    }

    func testGlossaryRoutesAndInlineLinksSurviveLocalization() {
        let term = GlossaryTerms.term(slug: "deposit-facility-rate")
        XCTAssertEqual(term?.id, "deposit-facility-rate")
        XCTAssertTrue(term?.def.contains(BankCode.ecb.shortName) == true)
        XCTAssertEqual(Set(GlossaryTerms.all.map(\.slug)).count, GlossaryTerms.all.count)
        let article = AttributedString.article(
            "See it in action on the [decision calendar](rateradar://home) or read the [full methodology](rateradar://methodology)."
        )
        XCTAssertEqual(Set(article.runs.compactMap { $0.link?.absoluteString }),
                       ["rateradar://home", "rateradar://methodology"])
    }

    func testLocalizedOutcomeIsDisplayOnly() throws {
        for raw in ["Hold", "-50bp", "-25bp", "+25bp", "+50bp"] {
            let saved = AlertEngine.OutcomeSnapshot(meetingId: "m", topLabel: raw, topProbability: 0.6)
            let restored = try JSONDecoder().decode(AlertEngine.OutcomeSnapshot.self, from: JSONEncoder().encode(saved))
            XCTAssertEqual(restored.topLabel, raw)
            XCTAssertNil(AlertEngine.detectShift(
                bankShort: "Fed", previous: restored, currentTopLabel: raw,
                currentTopProbability: 0.61, meetingId: "m"
            ))
            let alert = try XCTUnwrap(AlertEngine.detectShift(
                bankShort: "Fed", previous: restored, currentTopLabel: raw,
                currentTopProbability: 0.74, meetingId: "m"
            ))
            XCTAssertTrue(alert.body.contains(RateDisplay.outcome(raw)))
            XCTAssertTrue(alert.body.contains("+14"))
        }
        XCTAssertEqual(BankCode.ecb.rawValue, "ECB")
        XCTAssertEqual(RateDisplay.outcome("custom"), "custom")
    }

    func testPresentationPreservesRoundingAndWireFormats() throws {
        let instant = try XCTUnwrap(RateMath.parseTimestamp("2027-03-17T18:00:00Z"))
        XCTAssertEqual(RateMath.berlinISOTime(instant), "2027-03-17T19:00:00.000+01:00")
        XCTAssertEqual(RateMath.berlinDay(instant), "2027-03-17")
        XCTAssertTrue(RateMath.berlinTimestamp(instant).contains("19:00"))
        XCTAssertEqual(RateDisplay.signedBps(-0.4), "-0")
        XCTAssertEqual(RateDisplay.signedBps(2.5), "+3")
        XCTAssertEqual(RateDisplay.probability(0.125).filter { !$0.isWhitespace }, "13%")
        let rate = RateDisplay.percent(4.125, digits: 2).filter { !$0.isWhitespace }
        let separator = RateDisplay.locale.decimalSeparator ?? "."
        XCTAssertEqual(rate, "4\(separator)12%")
        if Bundle.main.preferredLocalizations.first == "en" {
            XCTAssertEqual(RateMath.shortDate("2026-06-17"), "Jun 17")
            XCTAssertEqual(RateMath.weekdayShortDate("2026-06-17"), "Wed, Jun 17")
            XCTAssertEqual(RateMath.shortDateYear("2027-03-17"), "Mar 17, 2027")
            XCTAssertEqual(RateMath.berlinTimestamp(instant), "Mar 17, 2027 · 19:00 Berlin")
            let meeting = try XCTUnwrap(DecisionCalendar.meeting(id: "FED-2027-03-17"))
            XCTAssertEqual(AlertEngine.reminderContent(meeting: meeting, kind: .dayBefore)?.title,
                           "Fed decides tomorrow")
            XCTAssertEqual(RateDisplay.outcome("Hold"), "Hold")
        } else {
            XCTAssertNotEqual(RateDisplay.outcome("Hold"), "Hold")
        }
    }
}
