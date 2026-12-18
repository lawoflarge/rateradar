"""diff_engine — compute derived content from snapshot history.

Reads (relative to a snapshots root):
  <root>/fed/latest.json
  <root>/fed/series.json
  <root>/ecb/latest.json
  <root>/ecb/series.json

Plus a manual file:
  services/data-pipeline/actuals.json

Writes (relative to a content root):
  <content>/briefs/<YYYY-MM-DD>.json
  <content>/briefs/index.json
  <content>/meetings/<bank>-<date>/timeline.json
  <content>/scoreboard.json
  <content>/embed/<bank>-<date>.svg

No network I/O. Pure data transformation. Designed to run inside the existing
GitHub Actions cron after the snapshot job lands, producing one atomic commit
that contains both the snapshots and the derived content.

actuals.json schema (one object per past meeting, manually appended by Levin):
  {
    "meeting_id": "FED-2026-06-17",     # synthetic id: <BANK>-<YYYY-MM-DD>
    "decision": "cut_25",                # human label
    "decision_bps": -25,                  # canonical: -50, -25, 0, 25, 50
    "effective_date": "2026-06-17"
  }
"""

from __future__ import annotations

import argparse
import json
import math
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from .fed_fetcher import (
    decision_time,
    outcomes_around,
    published_midpoint,
    quote_is_current,
    upcoming_decisions,
)

BERLIN = ZoneInfo("Europe/Berlin")


@dataclass(frozen=True)
class SnapshotRow:
    meeting_date: str
    outcome_label: str
    outcome_delta_bps: int
    probability: float
    post_meeting_rate: float


@dataclass(frozen=True)
class Snapshot:
    bank_code: str
    snapshot_at: str
    rows: list[SnapshotRow]
    source_date: date | None = None


@dataclass(frozen=True)
class SeriesPoint:
    snapshot_at: str
    outcome_label: str
    delta_bps: int
    probability: float


@dataclass(frozen=True)
class Actual:
    meeting_id: str
    decision: str
    decision_bps: int
    effective_date: str


def _session(value: Any) -> date | None:
    if value is None:
        return None
    day = date.fromisoformat(value)
    if value != day.isoformat():
        raise ValueError("Noncanonical session")
    return day


def _instant(value: Any) -> datetime:
    when = datetime.fromisoformat(value)
    if when.tzinfo is None:
        raise ValueError("Missing capture zone")
    return when


def _valid_distribution(rows: list[SnapshotRow]) -> bool:
    """Accept the same five outcomes and rounding tolerance as the public API."""
    if len(rows) != 5:
        return False
    for row in rows:
        if (
            type(row.outcome_delta_bps) is not int
            or type(row.probability) not in (int, float)
            or not 0 <= row.probability <= 1
            or type(row.post_meeting_rate) not in (int, float)
            or not math.isfinite(row.post_meeting_rate)
        ):
            return False
    ordered = sorted(rows, key=lambda row: row.outcome_delta_bps)
    expected = outcomes_around(ordered[2].post_meeting_rate)
    return abs(sum(row.probability for row in rows) - 1) <= 0.00025 and all(
        row.outcome_delta_bps == spec.delta_bps
        and row.outcome_label == spec.label
        and abs(row.post_meeting_rate - spec.post_meeting_rate) < 0.000001
        for row, spec in zip(ordered, expected, strict=True)
    )


def load_snapshot(snapshots_dir: Path, bank: str) -> Snapshot | None:
    """Require one dated, continuous market curve. Never publish spot or demo data."""
    path = snapshots_dir / bank.lower() / "latest.json"
    if bank != "FED" or not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        captured = _instant(data["snapshot_at"])
        basis = data.get("estimation_basis")
        if data.get("bank_code") != bank or not str(basis).startswith("forward-implied"):
            return None
        by_day: dict[str, list[SnapshotRow]] = {}
        session = _session(data.get("source_date"))
        for r in data["rows"]:
            day = date.fromisoformat(r["meeting_date"]).isoformat()
            if day != r["meeting_date"] or r.get("estimation_basis", basis) != basis:
                return None
            quote = _session(r.get("source_date", data.get("source_date")))
            if quote is None or (session is not None and session != quote):
                return None
            session = quote
            by_day.setdefault(day, []).append(
                SnapshotRow(
                    day,
                    r["outcome_label"],
                    r["outcome_delta_bps"],
                    r["probability"],
                    r["post_meeting_rate"],
                )
            )
        if session is None or not quote_is_current(session, captured, captured):
            return None
        expected = published_midpoint(captured)
        rows = []
        for day in sorted(by_day):
            group = by_day[day]
            if not _valid_distribution(group):
                return None
            hold = next(r.post_meeting_rate for r in group if r.outcome_delta_bps == 0)
            if expected is not None and abs(hold - expected) > 0.0002:
                return None
            expected = hold + sum(r.probability * r.outcome_delta_bps for r in group) / 100
            rows.extend(group)
        return Snapshot(bank, data["snapshot_at"], rows, session) if rows else None
    except (AttributeError, KeyError, TypeError, ValueError, OverflowError, FileNotFoundError):
        return None


def load_series(
    snapshots_dir: Path, bank: str, now: datetime | None = None
) -> dict[str, list[SeriesPoint]]:
    """Keep whole valid runs only. Older historical runs may lack a quote day."""
    path = snapshots_dir / bank.lower() / "series.json"
    if bank != "FED" or not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    if not isinstance(data, dict) or data.get("bank_code") != bank:
        return {}
    series = data.get("series")
    if not isinstance(series, dict):
        return {}
    out: dict[str, list[SeriesPoint]] = {}
    for day, points in series.items():
        try:
            meeting = date.fromisoformat(day)
        except ValueError:
            continue
        if day != meeting.isoformat() or not isinstance(points, list):
            continue
        cutoff = decision_time(bank, meeting)
        runs: dict[datetime, list[dict[str, Any]]] = {}
        for point in points:
            try:
                instant = _instant(point["snapshot_at"])
            except (TypeError, KeyError, ValueError):
                continue
            if instant < cutoff and (now is None or instant <= now):
                runs.setdefault(instant, []).append(point)
        valid: list[SeriesPoint] = []
        for captured, run in sorted(runs.items()):
            try:
                sessions = {_session(p.get("source_date")) for p in run}
                if len(sessions) != 1 or any(
                    not str(p.get("estimation_basis")).startswith("forward-implied") for p in run
                ):
                    continue
                session = sessions.pop()
                if session is not None and not quote_is_current(session, captured, captured):
                    continue
                rows = [
                    SnapshotRow(
                        day,
                        p["outcome_label"],
                        p["delta_bps"],
                        p["probability"],
                        p["post_meeting_rate"],
                    )
                    for p in run
                ]
                if _valid_distribution(rows):
                    valid.extend(
                        SeriesPoint(
                            run[0]["snapshot_at"],
                            row.outcome_label,
                            row.outcome_delta_bps,
                            row.probability,
                        )
                        for row in rows
                    )
            except (KeyError, TypeError, ValueError, OverflowError, FileNotFoundError):
                continue
        if valid:
            out[day] = valid
    return out


def load_actuals(path: Path) -> list[Actual]:
    """Read actuals.json. Returns [] if file missing or empty array.

    Normalises meeting_id so the bank prefix is uppercase, since the canonical
    synthetic id format is <UPPERCASE_BANK>-<YYYY-MM-DD>. This protects against
    a silent join failure if someone appends a row with a lowercase prefix.
    """
    if not path.exists():
        return []
    data = json.loads(path.read_text(encoding="utf-8"))
    return [
        Actual(
            meeting_id=_normalise_meeting_id(str(row["meeting_id"])),
            decision=str(row["decision"]),
            decision_bps=int(row["decision_bps"]),
            effective_date=str(row["effective_date"]),
        )
        for row in data
    ]


def _normalise_meeting_id(meeting_id: str) -> str:
    """Force the bank prefix to uppercase: 'fed-2026-06-17' -> 'FED-2026-06-17'."""
    bank, _, rest = meeting_id.partition("-")
    return f"{bank.upper()}-{rest}" if rest else meeting_id


# Exclude intraday shifts between the two scheduled checks.
PRIOR_MIN_AGE_HOURS = 18


def _pick_prior_point(
    series_points: list[SeriesPoint], delta_bps: int, now: datetime
) -> SeriesPoint | None:
    """Most recent point with matching delta_bps and snapshot_at <= now - 18h."""
    cutoff_dt = now - timedelta(hours=PRIOR_MIN_AGE_HOURS)
    candidates = [
        p
        for p in series_points
        if p.delta_bps == delta_bps and datetime.fromisoformat(p.snapshot_at) <= cutoff_dt
    ]
    if not candidates:
        return None
    return max(candidates, key=lambda p: datetime.fromisoformat(p.snapshot_at))


def compute_brief(
    fed_snapshot: Snapshot,
    ecb_snapshot: Snapshot | None,
    fed_series: dict[str, list[SeriesPoint]],
    ecb_series: dict[str, list[SeriesPoint]],
    *,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Return the daily brief using the portfolio's Berlin calendar day.

    Schema:
      {
        "date": "YYYY-MM-DD",
        "generated_at": "<ISO>",
        "headline": {
          "meeting_id": "FED-2026-06-17",
          "bank_code": "FED",
          "meeting_date": "2026-06-17",
          "outcome_label": "Hold",
          "outcome_delta_bps": 0,
          "prior_probability": 0.45,
          "current_probability": 0.55,
          "delta_pp": 10.0
        },
        "top_shifts": [<up to 3 same-shape entries>],
        "calendar_context": []   # populated in PR-3 by FRED lookup
      }
    """
    now = now or datetime.now(UTC)
    today = now.astimezone(BERLIN).date().isoformat()

    shifts: list[dict[str, Any]] = []
    for snap, series in ((fed_snapshot, fed_series), (ecb_snapshot, ecb_series)):
        if snap is None:
            continue
        for row in snap.rows:
            points = series.get(row.meeting_date) or []
            prior = _pick_prior_point(points, row.outcome_delta_bps, now)
            if prior is None:
                continue
            delta_pp = (row.probability - prior.probability) * 100.0
            shifts.append(
                {
                    "meeting_id": f"{snap.bank_code}-{row.meeting_date}",
                    "bank_code": snap.bank_code,
                    "meeting_date": row.meeting_date,
                    "outcome_label": row.outcome_label,
                    "outcome_delta_bps": row.outcome_delta_bps,
                    "prior_probability": prior.probability,
                    "current_probability": row.probability,
                    "delta_pp": delta_pp,
                }
            )

    shifts.sort(key=lambda s: abs(s["delta_pp"]), reverse=True)
    headline = shifts[0] if shifts else None
    top_shifts = shifts[:3]

    return {
        "date": today,
        "generated_at": now.isoformat(),
        "headline": headline,
        "top_shifts": top_shifts,
        "calendar_context": [],
    }


def compute_meeting_timeline(
    bank_code: str, meeting_date: str, series_points: list[SeriesPoint]
) -> dict[str, Any]:
    """Return per-meeting annotated timeline JSON.

    Schema:
      {
        "meeting_id": "FED-2026-06-17",
        "bank_code": "FED",
        "meeting_date": "2026-06-17",
        "series": { -25: [{snapshot_at, probability}, ...], 0: [...], ... },
        "top_shifts": [
          { "from_snapshot_at": "...", "to_snapshot_at": "...",
            "outcome_label": "Hold", "outcome_delta_bps": 0,
            "from_probability": 0.30, "to_probability": 0.55,
            "delta_pp": 25.0 },
          ... up to 3 ...
        ]
      }
    """
    by_outcome: dict[int, list[SeriesPoint]] = {}
    for p in series_points:
        by_outcome.setdefault(p.delta_bps, []).append(p)
    for k in by_outcome:
        by_outcome[k].sort(key=lambda p: datetime.fromisoformat(p.snapshot_at))

    series_out: dict[int, list[dict[str, Any]]] = {}
    for delta_bps, points in by_outcome.items():
        series_out[delta_bps] = [
            {"snapshot_at": p.snapshot_at, "probability": p.probability} for p in points
        ]

    shifts: list[dict[str, Any]] = []
    for delta_bps, points in by_outcome.items():
        for prev, cur in zip(points, points[1:], strict=False):
            delta_pp = (cur.probability - prev.probability) * 100.0
            if abs(delta_pp) < 0.5:  # ignore noise below 0.5pp
                continue
            shifts.append(
                {
                    "from_snapshot_at": prev.snapshot_at,
                    "to_snapshot_at": cur.snapshot_at,
                    "outcome_label": cur.outcome_label,
                    "outcome_delta_bps": delta_bps,
                    "from_probability": prev.probability,
                    "to_probability": cur.probability,
                    "delta_pp": delta_pp,
                }
            )
    shifts.sort(key=lambda s: abs(s["delta_pp"]), reverse=True)

    return {
        "meeting_id": f"{bank_code.upper()}-{meeting_date}",
        "bank_code": bank_code.upper(),
        "meeting_date": meeting_date,
        "series": series_out,
        "top_shifts": shifts[:3],
    }


# Compare a fixed interval before each official release instant.
DAY_BEFORE_MIN_HOURS = 12
DAY_BEFORE_MAX_HOURS = 48


def _day_before_snapshot(
    series_points: list[SeriesPoint], bank: str, meeting_date: str
) -> list[SeriesPoint] | None:
    """Return the last run 12 to 48 hours before the scheduled announcement."""
    meeting_dt = decision_time(bank, date.fromisoformat(meeting_date)).astimezone(UTC)
    upper_dt = meeting_dt - timedelta(hours=DAY_BEFORE_MIN_HOURS)
    lower_dt = meeting_dt - timedelta(hours=DAY_BEFORE_MAX_HOURS)

    qualifying = [
        p for p in series_points if lower_dt <= datetime.fromisoformat(p.snapshot_at) <= upper_dt
    ]
    if not qualifying:
        return None
    chosen_at = max(qualifying, key=lambda p: datetime.fromisoformat(p.snapshot_at)).snapshot_at
    return [p for p in qualifying if p.snapshot_at == chosen_at]


def compute_scoreboard(
    *,
    actuals: list[Actual],
    fed_series: dict[str, list[SeriesPoint]],
    ecb_series: dict[str, list[SeriesPoint]],
) -> dict[str, Any]:
    """Return scoreboard JSON aggregated from actuals + series.

    Schema:
      {
        "generated_at": "<ISO>",
        "total_meetings": int,                  # how many actuals had a usable snapshot
        "overall_hit_rate": float | null,       # null if total_meetings == 0
        "per_bank": { "FED": float|null, "ECB": float|null },
        "biggest_misses": [
          { "meeting_id", "bank_code", "actual_decision_bps",
            "day_before_top_outcome_delta_bps",
            "day_before_top_probability", "miss_magnitude" },
          ... top 5 ...
        ],
        "longest_streak": int,                  # consecutive most-recent hits
        "history": [ { meeting_id, bank_code, hit: bool, meeting_date }, ... ]
      }

    miss_magnitude semantics: for a row in `biggest_misses`, the spec formula
    `|day_before_top_prob - 1{actual == top}|` reduces to `day_before_top_prob`
    because `actual != top` for every miss. So `miss_magnitude` equals the
    day-before probability the market assigned to the (wrong) top outcome —
    higher = market was more confidently wrong.
    """
    by_bank = {"FED": fed_series, "ECB": ecb_series}

    history: list[dict[str, Any]] = []
    misses: list[dict[str, Any]] = []

    for actual in actuals:
        bank, _, _ = actual.meeting_id.partition("-")
        series = by_bank.get(bank, {})
        meeting_date = actual.meeting_id.split("-", 1)[1]
        day_before = _day_before_snapshot(series.get(meeting_date, []), bank, meeting_date)
        if day_before is None:
            continue  # no usable snapshot — exclude from stats
        top = max(day_before, key=lambda p: p.probability)
        hit = top.delta_bps == actual.decision_bps
        history.append(
            {
                "meeting_id": actual.meeting_id,
                "bank_code": bank,
                "meeting_date": meeting_date,
                "hit": hit,
            }
        )
        if not hit:
            misses.append(
                {
                    "meeting_id": actual.meeting_id,
                    "bank_code": bank,
                    "actual_decision_bps": actual.decision_bps,
                    "day_before_top_outcome_delta_bps": top.delta_bps,
                    "day_before_top_probability": top.probability,
                    "miss_magnitude": top.probability,
                }
            )

    history.sort(key=lambda h: h["meeting_date"])

    total = len(history)
    hits = sum(1 for h in history if h["hit"])
    overall: float | None = (hits / total) if total else None

    per_bank: dict[str, float | None] = {"FED": None, "ECB": None}
    for bank in per_bank.keys():
        bank_rows = [h for h in history if h["bank_code"] == bank]
        if bank_rows:
            per_bank[bank] = sum(1 for h in bank_rows if h["hit"]) / len(bank_rows)

    longest = 0
    streak = 0
    for h in reversed(history):
        if h["hit"]:
            streak += 1
            longest = max(longest, streak)
        else:
            streak = 0

    misses.sort(key=lambda m: m["miss_magnitude"], reverse=True)

    return {
        "generated_at": datetime.now(UTC).isoformat(),
        "total_meetings": total,
        "overall_hit_rate": overall,
        "per_bank": per_bank,
        "biggest_misses": misses[:5],
        "longest_streak": longest,
        "history": history,
    }


# Wire Room palette (mirrors apps/web/src/app/globals.css tokens).
_WIRE = {
    "paper": "#F5F1E8",
    "ink": "#0E0E0E",
    "ink_soft": "#3C3935",
    "ink_mute": "#7A7570",
    "cut": "#C8841C",
    "hike": "#A8312A",
    "hold": "#3E5640",
    "rule": "#0E0E0E33",
}


def _outcome_color(delta_bps: int) -> str:
    if delta_bps < 0:
        return _WIRE["cut"]
    if delta_bps > 0:
        return _WIRE["hike"]
    return _WIRE["hold"]


def _sparkline_path(points: list[float], x0: int, y0: int, width: int, height: int) -> str:
    if len(points) < 2:
        return ""
    lo, hi = 0.0, 1.0  # probabilities are always [0, 1]
    n = len(points)
    coords = []
    for i, p in enumerate(points):
        x = x0 + (i / (n - 1)) * width
        y = y0 + height - ((p - lo) / (hi - lo)) * height
        coords.append(f"{x:.1f},{y:.1f}")
    return "M " + " L ".join(coords)


def _short_date(meeting_date: str) -> str:
    """`2026-06-17` -> `Jun 17, 2026`."""
    dt = datetime.fromisoformat(meeting_date + "T00:00:00+00:00")
    return dt.strftime("%b %d, %Y")


def render_embed_svg(
    bank_code: str,
    meeting_date: str,
    snapshot: Snapshot,
    series: dict[str, list[SeriesPoint]],
) -> str:
    """Render a 600x200 Wire Room embed card. Returns the full SVG text.

    Contract: must include "Powered by RateRadar" and stay under 5KB.
    """
    rows_for_meeting = [r for r in snapshot.rows if r.meeting_date == meeting_date]
    if not _valid_distribution(rows_for_meeting):
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200" '
            'width="600" height="200">'
            f'<rect width="600" height="200" fill="{_WIRE["paper"]}"/>'
            f'<text x="300" y="100" text-anchor="middle" font-family="sans-serif" '
            f'font-size="14" fill="{_WIRE["ink_mute"]}">No data available</text>'
            f'<text x="300" y="175" text-anchor="middle" font-family="sans-serif" '
            f'font-size="10" fill="{_WIRE["ink_mute"]}">Powered by RateRadar</text>'
            "</svg>"
        )

    top = max(rows_for_meeting, key=lambda r: r.probability)
    color = _outcome_color(top.outcome_delta_bps)

    pts = series.get(meeting_date, [])
    top_pts = sorted(
        (p for p in pts if p.delta_bps == top.outcome_delta_bps),
        key=lambda p: datetime.fromisoformat(p.snapshot_at),
    )
    sparkline_d = _sparkline_path(
        [p.probability for p in top_pts], x0=360, y0=60, width=220, height=80
    )

    pct = round(top.probability * 100)
    captured = _instant(snapshot.snapshot_at).astimezone(BERLIN).strftime("%Y-%m-%d %H:%M %Z")
    bank_label = "Federal Reserve" if bank_code == "FED" else "European Central Bank"
    outcome_word = "Hold rates" if top.outcome_label == "Hold" else f"Move {top.outcome_label}"

    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200" '
        'width="600" height="200" role="img" '
        f'aria-label="RateRadar estimate for {bank_code} {meeting_date}">'
        f'<rect width="600" height="200" fill="{_WIRE["paper"]}"/>'
        f'<text x="20" y="30" font-family="sans-serif" font-size="11" '
        f'letter-spacing="1.5" fill="{_WIRE["ink_mute"]}">'
        f"{bank_label.upper()} · {_short_date(meeting_date).upper()}</text>"
        f'<text x="20" y="80" font-family="Georgia, serif" font-size="32" '
        f'fill="{_WIRE["ink"]}">{outcome_word}</text>'
        f'<text x="20" y="130" font-family="monospace" font-size="42" '
        f'fill="{color}">{pct}%</text>'
        f'<text x="20" y="155" font-family="sans-serif" font-size="11" '
        f'fill="{_WIRE["ink_mute"]}">market-implied probability</text>'
        f'<path d="{sparkline_d}" stroke="{color}" stroke-width="1.5" fill="none"/>'
        f'<line x1="20" y1="180" x2="580" y2="180" stroke="{_WIRE["rule"]}"/>'
        f'<text x="20" y="195" font-family="sans-serif" font-size="10" '
        f'fill="{_WIRE["ink_mute"]}">Powered by RateRadar · '
        f"rateradar-web.vercel.app · {captured}</text>"
        "</svg>"
    )


def _write_json(path: Path, data: dict[str, Any] | list[Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def _read_existing_brief_index(content_dir: Path) -> list[dict[str, Any]]:
    """Read content/briefs/index.json if it exists, else return []."""
    p = content_dir / "briefs" / "index.json"
    if not p.exists():
        return []
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        return list(data.get("briefs", []))
    except Exception:
        return []


def _current_snapshot(root: Path, bank: str, now: datetime) -> Snapshot | None:
    """A later forecast is no longer current once its first decision is announced."""
    snap = load_snapshot(root, bank)
    if not snap or not snap.rows:
        return None
    captured = datetime.fromisoformat(snap.snapshot_at)
    if captured.tzinfo is None or not now - timedelta(days=4) < captured <= now:
        return None
    if snap.source_date is None or not quote_is_current(snap.source_date, captured, now):
        return None
    dates = sorted({date.fromisoformat(row.meeting_date) for row in snap.rows})
    for instant in (captured, now):
        if dates != upcoming_decisions(bank, instant)[: len(dates)]:
            return None
    return snap


def run(
    *,
    snapshots_dir: Path,
    actuals_path: Path,
    content_dir: Path,
    now_iso: str | None = None,
) -> None:
    """Run the full diff engine: read snapshots, write all derived content.

    Idempotent within a UTC second — overwrites today's brief on each run.
    Multiple runs per day intentionally clobber earlier briefs; the latest
    snapshot is the source of truth for that day.
    """
    now = datetime.fromisoformat(now_iso) if now_iso else datetime.now(UTC)

    fed_snap = _current_snapshot(snapshots_dir, "FED", now)
    ecb_snap = _current_snapshot(snapshots_dir, "ECB", now)
    fed_series = load_series(snapshots_dir, "FED", now)
    ecb_series = load_series(snapshots_dir, "ECB", now)
    actuals = load_actuals(actuals_path)

    # --- Brief ---
    if fed_snap:
        brief = compute_brief(fed_snap, ecb_snap, fed_series, ecb_series, now=now)
        _write_json(content_dir / "briefs" / f"{brief['date']}.json", brief)

        index_entries = _read_existing_brief_index(content_dir)
        existing_dates = {e["date"] for e in index_entries}
        if brief["date"] not in existing_dates:
            index_entries.append({"date": brief["date"]})
        # Sort newest first; also overwrite headline summary in index for today.
        for e in index_entries:
            if e["date"] == brief["date"]:
                e["headline_meeting_id"] = (
                    brief["headline"]["meeting_id"] if brief["headline"] else None
                )
                e["headline_delta_pp"] = (
                    brief["headline"]["delta_pp"] if brief["headline"] else None
                )
        index_entries.sort(key=lambda e: e["date"], reverse=True)
        _write_json(
            content_dir / "briefs" / "index.json",
            {"generated_at": now.isoformat(), "briefs": index_entries},
        )

    # --- Per-meeting timelines + embed SVGs (one of each per upcoming meeting) ---
    for snap, series in ((fed_snap, fed_series), (ecb_snap, ecb_series)):
        if snap is None:
            continue
        meeting_dates = sorted({r.meeting_date for r in snap.rows})
        for md in meeting_dates:
            tl = compute_meeting_timeline(snap.bank_code, md, series.get(md, []))
            _write_json(content_dir / "meetings" / tl["meeting_id"] / "timeline.json", tl)
            svg = render_embed_svg(snap.bank_code, md, snap, series)
            embed_path = content_dir / "embed" / f"{tl['meeting_id']}.svg"
            embed_path.parent.mkdir(parents=True, exist_ok=True)
            embed_path.write_text(svg, encoding="utf-8")

    # --- Scoreboard ---
    scoreboard = compute_scoreboard(actuals=actuals, fed_series=fed_series, ecb_series=ecb_series)
    _write_json(content_dir / "scoreboard.json", scoreboard)


def main() -> int:
    parser = argparse.ArgumentParser(description="RateRadar diff engine")
    parser.add_argument(
        "--snapshots-dir",
        type=Path,
        default=Path("services/data-pipeline/snapshots"),
        help="Root snapshots dir (contains fed/, ecb/).",
    )
    parser.add_argument(
        "--actuals-path",
        type=Path,
        default=Path("services/data-pipeline/actuals.json"),
        help="Manually-maintained actuals file.",
    )
    parser.add_argument(
        "--content-dir",
        type=Path,
        default=Path("content"),
        help="Output content dir (will be created).",
    )
    args = parser.parse_args()

    run(
        snapshots_dir=args.snapshots_dir,
        actuals_path=args.actuals_path,
        content_dir=args.content_dir,
    )
    return 0


if __name__ == "__main__":
    import sys

    sys.exit(main())
