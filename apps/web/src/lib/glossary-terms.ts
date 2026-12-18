/**
 * Single source of truth for glossary terms, used by the glossary index,
 * the per-term `/glossary/[term]` pages, and the sitemap. Slugs are explicit
 * and stable (don't auto-derive from `term`, so wording can change without
 * breaking URLs / losing SEO).
 */
export interface GlossaryTerm {
  slug: string;
  term: string;
  def: string;
}

export const TERMS: GlossaryTerm[] = [
  {
    slug: "basis-points",
    term: "Basis point (bp / bps)",
    def: "One hundredth of a percent. A 25 bps rate cut moves the target rate down by 0.25 percentage points (e.g., from 4.50% to 4.25%).",
  },
  {
    slug: "fomc",
    term: "FOMC",
    def: "The Federal Open Market Committee sets the target range for the federal funds rate. Some meetings focus on strategy. The October 2027 discussion has no scheduled rate decision.",
  },
  {
    slug: "fed-funds-target-rate",
    term: "Fed Funds Target Rate",
    def: "The interest rate the Fed targets for overnight lending between banks. Published as a 25-bp-wide range, for example 4.25% to 4.50%. The midpoint is what we use as the anchor for probability calculations.",
  },
  {
    slug: "deposit-facility-rate",
    term: "Deposit Facility Rate (DFR)",
    def: "The interest rate banks receive on overnight deposits with the ECB. The ECB publishes a decision date and an effective date, which can differ.",
  },
  {
    slug: "estr",
    term: "€STR",
    def: "Euro Short-Term Rate. The reference overnight rate in the eurozone, published by the ECB. Closely tracks the DFR (typically about 5 to 10 bps below).",
  },
  {
    slug: "ois",
    term: "OIS (Overnight Index Swap)",
    def: "A swap contract where one side pays a fixed rate and the other pays the geometric average of an overnight rate (€STR for Europe, SOFR for the US). OIS curves are how markets price future central-bank policy.",
  },
  {
    slug: "fed-funds-futures",
    term: "Fed Funds Futures",
    def: "CME-traded futures contracts that settle to the monthly average of the daily effective Fed Funds rate. The source of Fed probability calculations. Each contract month's price implies the market's average expected rate for that month.",
  },
  {
    slug: "priced-in",
    term: "Priced in",
    def: "When markets have already adjusted futures prices to reflect an expected outcome, that outcome is 'priced in'. Actual moves that are fully priced in tend not to move asset prices much; surprises do.",
  },
  {
    slug: "hawkish-dovish",
    term: "Hawkish / Dovish",
    def: "Hawkish = inclined toward higher rates (tighter policy) to fight inflation. Dovish = inclined toward lower rates (easier policy) to support growth. Describes both central bank officials and market sentiment.",
  },
  {
    slug: "terminal-rate",
    term: "Terminal rate",
    def: "The market's expected peak (or trough) policy rate over a cycle. RateRadar's forward rate curve shows the market-implied path toward the current terminal.",
  },
  {
    slug: "conditional-probability",
    term: "Conditional probability",
    def: "The probability of an outcome at a future meeting GIVEN a specific outcome at an earlier meeting. Example: 'If the Fed cuts 25 bps in June, what's the probability of another cut in July?'",
  },
  {
    slug: "implied-rate-path",
    term: "Implied rate path",
    def: "The sequence of market-expected policy rates at each future meeting, derived by chaining per-meeting expected changes. The forward curve on RateRadar visualizes this.",
  },
  {
    slug: "cumulative-pricing",
    term: "Cumulative pricing",
    def: "The total expected change in the policy rate across all upcoming meetings in a window. For example, '-65 bps priced in by December' means markets expect roughly 2-3 cuts of 25 bps each by year-end.",
  },
];

export function getTerm(slug: string): GlossaryTerm | undefined {
  return TERMS.find((t) => t.slug === slug);
}
