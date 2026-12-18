import Foundation

/// 1:1 port of apps/web/src/lib/glossary-terms.ts — single source of truth for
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
            term: "Basis point (bp / bps)",
            def: "One hundredth of a percent. A 25 bps rate cut moves the target rate down by 0.25 percentage points (e.g., from 4.50% to 4.25%)."
        ),
        GlossaryTerm(
            slug: "fomc",
            term: "FOMC",
            def: "Federal Open Market Committee. The 12-member body at the Federal Reserve that sets the US policy interest rate. Some meetings focus on strategy. The 2027 calendar lists seven scheduled rate decisions."
        ),
        GlossaryTerm(
            slug: "fed-funds-target-rate",
            term: "Fed Funds Target Rate",
            def: "The interest rate the Fed targets for overnight lending between banks. Published as a 25-bp-wide range (e.g., 4.25–4.50%). The midpoint is what we use as the anchor for probability calculations."
        ),
        GlossaryTerm(
            slug: "deposit-facility-rate",
            term: "Deposit Facility Rate (DFR)",
            def: "The interest rate the ECB pays on overnight deposits from banks. Since 2023, the operational 'policy rate' for markets, which is what our ECB probabilities track."
        ),
        GlossaryTerm(
            slug: "estr",
            term: "€STR",
            def: "Euro Short-Term Rate. The reference overnight rate in the eurozone, published by the ECB. Closely tracks the DFR (typically about 5 to 10 bps below)."
        ),
        GlossaryTerm(
            slug: "ois",
            term: "OIS (Overnight Index Swap)",
            def: "A swap contract where one side pays a fixed rate and the other pays the geometric average of an overnight rate (€STR for Europe, SOFR for the US). OIS curves are how markets price future central-bank policy."
        ),
        GlossaryTerm(
            slug: "fed-funds-futures",
            term: "Fed Funds Futures",
            def: "CME-traded futures contracts that settle to the monthly average of the daily effective Fed Funds rate. The source of Fed probability calculations. Each contract month's price implies the market's average expected rate for that month."
        ),
        GlossaryTerm(
            slug: "priced-in",
            term: "Priced in",
            def: "When markets have already adjusted futures prices to reflect an expected outcome, that outcome is 'priced in'. Actual moves that are fully priced in tend not to move asset prices much; surprises do."
        ),
        GlossaryTerm(
            slug: "hawkish-dovish",
            term: "Hawkish / Dovish",
            def: "Hawkish = inclined toward higher rates (tighter policy) to fight inflation. Dovish = inclined toward lower rates (easier policy) to support growth. Describes both central bank officials and market sentiment."
        ),
        GlossaryTerm(
            slug: "terminal-rate",
            term: "Terminal rate",
            def: "The market's expected peak (or trough) policy rate over a cycle. RateRadar's forward rate curve shows the market-implied path toward the current terminal."
        ),
        GlossaryTerm(
            slug: "conditional-probability",
            term: "Conditional probability",
            def: "The probability of an outcome at a future meeting GIVEN a specific outcome at an earlier meeting. Example: 'If the Fed cuts 25 bps in June, what's the probability of another cut in July?'"
        ),
        GlossaryTerm(
            slug: "implied-rate-path",
            term: "Implied rate path",
            def: "The sequence of market-expected policy rates at each future meeting, derived by chaining per-meeting expected changes. The forward curve on RateRadar visualizes this."
        ),
        GlossaryTerm(
            slug: "cumulative-pricing",
            term: "Cumulative pricing",
            def: "The total expected change in the policy rate across all upcoming meetings in a window. For example, '-65 bps priced in by December' means markets expect roughly 2-3 cuts of 25 bps each by year-end."
        ),
    ]

    /// getTerm() from glossary-terms.ts.
    static func term(slug: String) -> GlossaryTerm? {
        all.first { $0.slug == slug }
    }
}
