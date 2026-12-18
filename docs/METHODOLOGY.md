# How RateRadar estimates Fed rate probabilities

This document describes the code in this checkout. The deployed website and
released app can use different revisions.

## 1. What the model estimates

For each eligible Fed decision, the model considers a hold and moves of
−50, −25, +25 or +50 basis points. A 25-basis-point change equals 0.25
percentage points. The rate path adds each probability-weighted move to
the previous estimate.

The scenario view lets you choose a starting outcome and keep later
estimated moves fixed. It does not recalculate conditional probabilities.
The ECB calendar and published policy rate are separate from these estimates.

## 2. Data sources and permissions

The [Fed fetcher](../services/data-pipeline/src/fed_fetcher.py) requests
30-Day Fed Funds futures (`ZQ`) for meeting months and the months immediately
after them. It uses dated Yahoo Finance `Close` values via `yfinance`. These
quotes can be delayed and are not verified exchange settlements. The Fed
path has no backup market feed. It uses no paid feed or FedWatch scraping.

The starting input is the midpoint of the published Fed target range in
percent. Verify it before a run and supply it through `--current-rate` or
`RR_FED_CURRENT_RATE`.

**Check data rights before use.** The [yfinance project](https://github.com/ranaroussi/yfinance)
describes research and educational use and flags personal-use restrictions.
Review the [Yahoo Developer Network guidelines](https://legal.yahoo.com/us/en/yahoo/guidelines/ydn/index.html),
[Yahoo API terms](https://legal.yahoo.com/us/en/yahoo/terms/product-atos/apiforydn/index.html)
and applicable exchange terms. Permission to store, display commercially
or redistribute quotes or derived figures has not been established. A
software license alone does not grant market data rights.

### Decision calendars

The [calendar files](../services/data-pipeline/src/calendars) record decision
dates. Check them against the central banks’ schedules when those change.

- The [FOMC calendar](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm)
  and the [November 12, 2026 revision](https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm)
  list seven tentative 2027 rate decisions on January 27, March 17, April 28,
  June 9, July 28, September 15 and November 17. The October 26–27 meeting
  covers strategy. December 8 is absent from the revised schedule.
- The [ECB calendar](https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html)
  lists monetary policy decisions on February 4, March 18, April 29, June 10,
  July 22, September 9, October 28 and December 16, 2027.

The Fed cutoff is 14:00 in New York. In Berlin that is usually 20:00 and
moves to 19:00 when the US and European daylight saving schedules differ.
The ECB cutoff is 14:15 in Berlin. The calendar uses the announcement date,
which can differ from the date a rate change takes effect.

## 3. From futures prices to implied rates

A Fed Funds futures price implies an average effective federal funds rate
for the contract month. For background, see [CME Group’s FedWatch methodology](https://www.cmegroup.com/articles/2023/understanding-the-cme-group-fedwatch-tool-methodology.html).

```text
monthly_avg = 100 − contract_price
```

For a single decision on day d of N calendar days, the model counts the
decision day at the prior rate. The new rate applies from the following day.

```text
monthly_avg = (d / N) × r_before + ((N − d) / N) × r_after
```

Section 10 explains how the model estimates the rate after the decision.

## 4. From implied rates to probabilities

An expected rate alone cannot uniquely determine five probabilities.
[RateRadar’s calculation](../services/data-pipeline/src/probability_calc.py)
assigns weight only to the two adjacent modeled rates that bracket the
estimate. For a lower rate L, higher rate H and expected rate E, it uses

```text
p_low  = (H − E) / (H − L)
p_high = 1 − p_low
```

The calculation bounds probabilities to [0, 1] and normalizes their sum.
A zero means this model assigned no weight to that outcome. The outcome
can still occur. These estimates can differ from CME FedWatch.

## 5. Multiple decisions in one month

The model assumes at most one scheduled rate decision per contract month.
A monthly average alone cannot isolate two separate changes. An additional
or unscheduled decision requires reviewing the calendar and assumptions.

## 6. ECB policy rate

The ECB `estr` path checks the published deposit facility rate from the ECB
Data Portal, with a FRED fallback for this rate. It exits without writing
an ECB forecast. The implementation has no forward €STR swap curve.
Older records that repeated the spot rate across meetings do not establish
the probability of a hold.

## 7. Schedule and freshness

The [workflow](../.github/workflows/pipeline-cron.yml) schedules two checks
per weekday using UTC cron entries. In Berlin these fall at **19:00 and
23:00 CET** in winter and **20:00 and midnight the following day CEST** in
summer. Jobs and quotes can be delayed. No extra meeting-day run is scheduled.

- `source_date` identifies the quote session in New York. The contracts must
  share one session. It cannot be later than the capture date in New York
  or more than four New York calendar days old.
- `snapshot_at` records the start of the run in UTC. The web app expires
  the snapshot after 96 hours, even if a file remains on disk.
- At a scheduled Fed announcement, the entire previous curve expires.
  A daily quote has no reliable intraday release time, so the next estimate
  requires a session dated strictly after that decision day.
- A missing source date makes a snapshot ineligible for a current forecast.
  Historical observations must precede their own decision cutoff.

## 8. Data checks and accuracy

The [web checks](../apps/web/src/lib/snapshots.ts) require five labeled
outcomes, finite probabilities between zero and one, a total of one within
rounding tolerance and consistent rates. The curve must start with the next
scheduled decision and use one capture and quote date. It ends at the first
missing or invalid meeting.

When no Fed estimate qualifies, `/api/fed/probabilities` returns an empty
data array and `/api/status` returns HTTP 503. With a usable Fed estimate,
status returns HTTP 200. The ECB probabilities endpoint returns an empty
data array. A completed job alone gives no assurance of a fresh forecast.

The [diff engine](../services/data-pipeline/src/diff_engine.py) can compare
saved estimates against recorded decisions. The [outcomes file](../services/data-pipeline/actuals.json)
contains no decisions as of 2026-12-18. There is no verified accuracy score
or automated comparison against live FedWatch probabilities.

## 9. Limitations

The effective rate can differ from the target midpoint. Thin trading can
make distant contracts less reliable. The model omits moves beyond 50 basis
points and depends on a maintained calendar and starting midpoint. These
figures are estimates for informational use only.

## 10. Cross-contract post-meeting-rate solve

The in-month calculation divides by the fraction of the month after the
decision. A July 29 decision leaves only 2/31 of the month. A one-basis-point
error in the monthly average would move the estimate by 15.5 basis points.

1. When the following month has no scheduled decision, the model prefers
   its implied average as an estimate of the post-decision rate. It does
   not assume January is free of decisions when processing December.
2. If that estimate is unavailable, the model can use the meeting month
   only if at least 20% of its days remain after the decision.

   ```text
   r_after = (monthly_avg − (d / N) × r_before) / (1 − d / N)
   ```

3. The first meeting starts at the configured target midpoint. Each later
   meeting starts at the preceding estimated rate. The Fed path rejects
   moves exceeding 50 basis points and withholds all meetings from the
   first gap onward.

## 11. Version notes

- **v1.3.0.** The pipeline checks quote dates, five-outcome distributions,
  release times and the starting rate. It excludes ECB spot-based forecasts.
- **v1.2.0.** Earlier snapshots labeled ECB estimates based on a repeated
  spot rate. Treat these as historical artifacts.
- **v1.1.0.** Cross-contract estimates and a minimum remaining weight
  reduced the impact of late-month price noise.
- **v0.1.** The initial prototype used a single-contract calculation.
