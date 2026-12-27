import Foundation

/// Localized terms and definitions. The single source of truth for
/// glossary terms, used by GlossaryView and GlossaryTermView. Slugs are explicit
/// and stable (don't auto-derive from `term`, so wording can change without
/// breaking routes).
struct GlossaryTerm: Hashable, Identifiable {
    let slug: String
    let term: String
    let def: String

    var id: String { slug }
}

enum GlossaryTerms {
    static let all: [GlossaryTerm] = [
        GlossaryTerm(
            slug: "basis-points",
            term: String(localized: "Basis point (bp / bps)"),
            def: String(localized: "One basis point is 0.01 percentage point. A cut of 25 basis points lowers the target rate by 0.25 percentage points, for example from 4.50% to 4.25%.")
        ),
        GlossaryTerm(
            slug: "fomc",
            term: String(localized: "FOMC"),
            def: String(localized: "Federal Open Market Committee. The 12-member body at the Federal Reserve that sets the US policy interest rate. Some meetings focus on strategy. The 2027 calendar lists seven scheduled rate decisions.")
        ),
        GlossaryTerm(
            slug: "fed-funds-target-rate",
            term: String(localized: "Fed Funds Target Rate"),
            def: String(localized: "The interest rate the Fed targets for overnight lending between banks. Published as a 25-bp-wide range (e.g., 4.25–4.50%). The midpoint is what we use as the anchor for probability calculations.")
        ),
        GlossaryTerm(
            slug: "deposit-facility-rate",
            term: String(localized: "Deposit Facility Rate (DFR)"),
            def: String(localized: "The rate the ECB pays banks on overnight deposits. RateRadar shows the published rate and decision dates. This rate alone cannot tell us the odds of a future ECB decision.")
        ),
        GlossaryTerm(
            slug: "estr",
            term: String(localized: "€STR"),
            def: String(localized: "Euro Short-Term Rate. The reference overnight rate in the eurozone, published by the ECB. It tends to follow the deposit facility rate.")
        ),
        GlossaryTerm(
            slug: "ois",
            term: String(localized: "OIS (Overnight Index Swap)"),
            def: String(localized: "A contract that exchanges a fixed rate for a compounded overnight rate over the same period. Common reference rates include €STR in the euro area and SOFR in the US. OIS curves reflect expectations for future rates.")
        ),
        GlossaryTerm(
            slug: "fed-funds-futures",
            term: String(localized: "Fed Funds Futures"),
            def: String(localized: "CME-traded futures contracts that settle to the monthly average of the daily effective Fed Funds rate. The source of Fed probability calculations. Each contract month's price implies the market's average expected rate for that month.")
        ),
        GlossaryTerm(
            slug: "priced-in",
            term: String(localized: "Priced in"),
            def: String(localized: "When markets have already adjusted futures prices to reflect an expected outcome, that outcome is 'priced in'. Actual moves that are fully priced in tend not to move asset prices much; surprises do.")
        ),
        GlossaryTerm(
            slug: "hawkish-dovish",
            term: String(localized: "Hawkish / Dovish"),
            def: String(localized: "Hawkish = inclined toward higher rates (tighter policy) to fight inflation. Dovish = inclined toward lower rates (easier policy) to support growth. Describes both central bank officials and market sentiment.")
        ),
        GlossaryTerm(
            slug: "terminal-rate",
            term: String(localized: "Terminal rate"),
            def: String(localized: "The highest or lowest policy rate the market expects in a cycle. The last meeting on the chart may come before that point.")
        ),
        GlossaryTerm(
            slug: "conditional-probability",
            term: String(localized: "Conditional probability"),
            def: String(localized: "The probability of an outcome given an earlier event. For example, how likely is a July cut if the Fed cuts rates in June? RateRadar scenarios change the starting rate and keep later probabilities fixed.")
        ),
        GlossaryTerm(
            slug: "implied-rate-path",
            term: String(localized: "Implied rate path"),
            def: String(localized: "The sequence of market-expected policy rates at each future meeting, derived by chaining per-meeting expected changes. The forward curve on RateRadar visualizes this.")
        ),
        GlossaryTerm(
            slug: "cumulative-pricing",
            term: String(localized: "Cumulative pricing"),
            def: String(localized: "The total expected change in the policy rate across all upcoming meetings in a window. For example, '-65 bps priced in by December' means markets expect roughly 2-3 cuts of 25 bps each by year-end.")
        ),
    ]

    /// getTerm() from glossary-terms.ts.
    static func term(slug: String) -> GlossaryTerm? {
        all.first { $0.slug == slug }
    }
}
