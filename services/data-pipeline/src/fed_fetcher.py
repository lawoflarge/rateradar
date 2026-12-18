"""High-level Fed-side fetcher.

Wires together:
- meeting calendar (from YAML)
- contract symbol resolution (which ZQ contracts cover the next N meetings)
- the configured price fetcher (any `PriceFetcher`)
- probability decomposition (from `probability_calc`)

The orchestrator (`main.py`) calls this, then writes snapshots to Supabase.
"""

from __future__ import annotations

import logging
import math
from calendar import monthrange
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import yaml

from .fetchers.base import ContractPrice, PriceFetcher
from .probability_calc import (
    Outcome,
    decompose_probabilities,
    implied_rate_from_price,
    is_plausible_post_rate,
    post_rate_from_bracketing_contract,
    solve_post_meeting_rate_in_month,
)

logger = logging.getLogger(__name__)

CALENDAR_DIR = Path(__file__).parent / "calendars"


@dataclass(frozen=True)
class MeetingProbability:
    """Computed probability for a single meeting outcome."""

    meeting_date: date
    outcome_label: str
    outcome_delta_bps: int
    probability: float
    post_meeting_rate: float
    source_date: date | None = None


def load_meetings(bank: str, year: int) -> list[date]:
    """Read meeting decision dates from the YAML calendar file."""
    path = CALENDAR_DIR / f"{bank.lower()}_{year}.yaml"
    if not path.exists():
        raise FileNotFoundError(f"No calendar at {path}")
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    return [
        entry["date"]
        for entry in data["meetings"]
        if entry.get("status", "scheduled") == "scheduled"
    ]


def decision_time(bank: str, day: date) -> datetime:
    """Scheduled announcement as a timezone-aware instant."""
    # Use each publisher's clock. US and European daylight saving dates differ.
    zone, release = {
        "fed": ("America/New_York", time(14)),
        "ecb": ("Europe/Berlin", time(14, 15)),
    }[bank.lower()]
    return datetime.combine(day, release, ZoneInfo(zone))


def upcoming_decisions(bank: str, as_of: datetime | None = None) -> list[date]:
    """Keep the current calendar until its final release, then load the next year."""
    now = as_of or datetime.now(UTC)
    if now.tzinfo is None:
        raise ValueError("Decision selection requires an explicit time zone")
    year = now.astimezone(ZoneInfo("Europe/Berlin")).year
    upcoming = [day for day in load_meetings(bank, year) if decision_time(bank, day) > now]
    return upcoming or load_meetings(bank, year + 1)


def symbol_for_month(contract_month: date) -> str:
    """Build our internal ZQ symbol for a given contract month (e.g. 2026-06-01 → ZQM26)."""
    from .fetchers.yfinance_source import MONTH_TO_CODE

    code = MONTH_TO_CODE[contract_month.month]
    year2 = contract_month.year % 100
    return f"ZQ{code}{year2:02d}"


def contracts_covering_meetings(meetings: list[date]) -> list[str]:
    """Return ZQ contract symbols for each meeting's month AND the following month.

    The following-month contract is the §10 bracketing contract: when the month
    after a meeting holds no FOMC meeting, that month's implied average is the
    post-meeting rate directly (see `compute_meeting_probabilities`). Fetching it
    lets late-month meetings (tiny post-meeting tail) solve via the bracket
    identity instead of being skipped. Order preserved, duplicates removed.
    """
    seen: set[str] = set()
    result: list[str] = []
    for meeting in meetings:
        first_of_month = date(meeting.year, meeting.month, 1)
        if meeting.month == 12:
            next_month = date(meeting.year + 1, 1, 1)
        else:
            next_month = date(meeting.year, meeting.month + 1, 1)
        for month_start in (first_of_month, next_month):
            sym = symbol_for_month(month_start)
            if sym not in seen:
                seen.add(sym)
                result.append(sym)
    return result


def next_month_has_meeting(meeting: date, meetings: list[date]) -> bool:
    """True if the calendar month immediately after `meeting`'s month holds a meeting.

    Drives the §10 bracketing decision: if the next month has NO meeting, that
    month's contract average is the post-meeting rate (identity solve); if it
    does, we must solve within the meeting's own month (and may have to skip a
    late-month meeting whose tail is too small).
    """
    if meeting.month == 12:
        nxt_year, nxt_month = meeting.year + 1, 1
    else:
        nxt_year, nxt_month = meeting.year, meeting.month + 1
    return any(m.year == nxt_year and m.month == nxt_month for m in meetings)


def outcomes_around(current_rate: float, bps_range: int = 50) -> list[Outcome]:
    """Build a realistic outcome set centered on the current target rate.

    For a current target of 4.375%, returns outcomes for -50bp, -25bp, Hold, +25bp, +50bp.
    """
    outcomes: list[Outcome] = []
    for delta in range(-bps_range, bps_range + 1, 25):
        label = "Hold" if delta == 0 else ("+" if delta > 0 else "") + f"{delta}bp"
        new_rate = current_rate + delta / 100.0
        outcomes.append(Outcome(label=label, delta_bps=delta, post_meeting_rate=new_rate))
    return outcomes


def compute_meeting_probabilities(
    meetings: list[date],
    contract_prices: list[ContractPrice],
    current_target_midpoint: float,
) -> list[MeetingProbability]:
    """For each upcoming meeting, compute probabilities of each possible outcome.

    Cross-contract solve (METHODOLOGY.md §10): each meeting's expected
    post-meeting rate is isolated using the contracts that bracket the meeting,
    rather than dividing a single month's average by a tiny post-meeting tail.

    - If the month AFTER the meeting holds no meeting, that next-month contract's
      implied average IS the post-meeting rate (identity — noise-stable).
    - Otherwise we solve within the meeting's own month, but refuse a tail too
      small to be numerically safe (`solve_post_meeting_rate_in_month`).
    - Solved rates are validated (`is_plausible_post_rate`); implausible or
      unsolvable meetings are flagged and skipped — never emitted as garbage.
    - `rate_before` for the next meeting is the *validated* post-rate, so a
      skipped/odd meeting never poisons its successors.
    """
    avg_by_month = {p.contract_month: implied_rate_from_price(p.price) for p in contract_prices}
    results: list[MeetingProbability] = []
    rate_before = current_target_midpoint

    for meeting in meetings:
        contract_month = date(meeting.year, meeting.month, 1)
        meeting_avg = avg_by_month.get(contract_month)
        if meeting.month == 12:
            next_month = date(meeting.year + 1, 1, 1)
        else:
            next_month = date(meeting.year, meeting.month + 1, 1)

        expected_post_rate: float | None = None
        # A single-year calendar cannot establish that January is decision-free.
        if meeting.month != 12 and not next_month_has_meeting(meeting, meetings):
            next_avg = avg_by_month.get(next_month)
            if next_avg is not None:
                expected_post_rate = post_rate_from_bracketing_contract(next_avg)

        if expected_post_rate is None:
            if meeting_avg is None:
                logger.warning("No usable contract price for meeting %s", meeting)
                continue
            days_in_month = monthrange(meeting.year, meeting.month)[1]
            try:
                expected_post_rate = solve_post_meeting_rate_in_month(
                    observed_monthly_avg=meeting_avg,
                    rate_before_meeting=rate_before,
                    meeting_day=meeting.day,
                    days_in_month=days_in_month,
                )
            except ValueError as exc:
                logger.warning("Skipping %s — cannot solve post-meeting rate: %s", meeting, exc)
                continue

        # A clipped outcome would not reconstruct the rate used by the next step.
        if not is_plausible_post_rate(expected_post_rate, rate_before, max_move_bps=50 + 1e-8):
            logger.warning(
                "Skipping %s — implausible solved post-rate %.3f from %.3f",
                meeting,
                expected_post_rate,
                rate_before,
            )
            continue

        outcomes = outcomes_around(rate_before, bps_range=50)
        probs = decompose_probabilities(expected_post_rate, outcomes)

        for outcome, prob in zip(outcomes, probs, strict=True):
            results.append(
                MeetingProbability(
                    meeting_date=meeting,
                    outcome_label=outcome.label,
                    outcome_delta_bps=outcome.delta_bps,
                    probability=prob,
                    post_meeting_rate=outcome.post_meeting_rate,
                )
            )

        # Chain only the VALIDATED post-rate into the next meeting.
        rate_before = expected_post_rate

    return results


def published_midpoint(instant: datetime) -> float | None:
    """Published Dec 9, effective Dec 10, through the next FOMC announcement."""
    # https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a1.htm
    if instant.astimezone(ZoneInfo("America/New_York")).date() >= date(2026, 12, 10) and (
        instant < decision_time("fed", date(2027, 1, 27))
    ):
        return 4.125
    return None


def quote_is_current(session: date, captured: datetime, now: datetime) -> bool:
    """A dated quote stays valid for up to four NY calendar days, never past a decision."""
    exchange = ZoneInfo("America/New_York")
    today = now.astimezone(exchange).date()
    if not today - timedelta(days=4) <= session <= captured.astimezone(exchange).date():
        return False
    # A same-day bar has no publication time. Wait for a later session when
    # the decision could have changed the starting rate under the curve.
    return not any(
        session <= day and decision_time("fed", day) <= now
        for y in range(session.year, today.year + 1)
        for day in load_meetings("fed", y)
    )


def run_fed_fetch(
    fetcher: PriceFetcher,
    current_target_midpoint: float,
    year: int | None = None,
    *,
    as_of: datetime | None = None,
) -> list[MeetingProbability]:
    """Top-level entrypoint — returns a flat list of computed probabilities."""
    now = as_of or datetime.now(UTC)
    meetings = load_meetings("fed", year) if year is not None else upcoming_decisions("fed", now)
    symbols = contracts_covering_meetings(meetings)
    if meetings and meetings[-1].month == 12:
        symbols = symbols[:-1]  # The unverified January bracket is never used.
    prices = fetcher.fetch(symbols)
    if year is not None:
        return compute_meeting_probabilities(meetings, prices, current_target_midpoint)

    published = published_midpoint(now)
    if published is not None and current_target_midpoint != published:
        logger.warning("Configured midpoint disagrees with the effective Fed rate")
        return []
    sessions = {p.as_of for p in prices}
    if len(sessions) != 1 or any(not math.isfinite(p.price) for p in prices):
        logger.warning("No coherent quote session available")
        return []
    session = sessions.pop()
    if not quote_is_current(session, now, now):
        logger.warning("No eligible quotes from session %s", session)
        return []

    rows = compute_meeting_probabilities(meetings, prices, current_target_midpoint)
    # Stop at the first unsolved meeting. The next one depends on its predecessor.
    solved = {r.meeting_date for r in rows}
    first_gap = next((day for day in meetings if day not in solved), date.max)
    return [replace(r, source_date=session) for r in rows if r.meeting_date < first_gap]
