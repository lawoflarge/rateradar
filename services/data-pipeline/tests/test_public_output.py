"""Regression cases for rate availability, provenance and public output."""

import json
import sys
from datetime import UTC, date, datetime
from pathlib import Path
from unittest.mock import Mock

import pytest

from src import main
from src.diff_engine import load_series, load_snapshot, run
from src.fed_fetcher import MeetingProbability, run_fed_fetch
from src.fetchers.base import ContractPrice
from src.fetchers.ecb_estr_source import EcbEstrFetcher
from src.fetchers.yfinance_source import parse_contract_month
from src.json_writer import write_snapshot_files

AS_OF = datetime(2026, 12, 18, 19, tzinfo=UTC)
SESSION = date(2026, 12, 17)
FORWARD = "forward-implied (test curve)"


class Curve:
    def __init__(
        self, day: date = SESSION, *, omit: str = "", overrides: dict[str, float] | None = None
    ) -> None:
        self.day = day
        self.omit = omit
        self.overrides = overrides or {}

    def fetch(self, symbols: list[str]) -> list[ContractPrice]:
        return [
            ContractPrice(sym, parse_contract_month(sym), self.overrides.get(sym, 95.875), self.day)
            for sym in symbols
            if sym != self.omit
        ]


def test_december_must_not_use_january_with_a_decision_as_a_clean_bracket() -> None:
    now = datetime(2026, 12, 8, 21, tzinfo=UTC)
    source = Curve(now.date(), overrides={"ZQF27": 96.125})
    rows = run_fed_fetch(source, 4.125, as_of=now)
    assert [(r.outcome_label, r.probability) for r in rows if r.probability] == [("Hold", 1.0)]


@pytest.mark.parametrize("day", [date(2026, 12, 13), date(2026, 12, 19)])
def test_stale_and_future_curves_cannot_publish(day: date) -> None:
    assert not run_fed_fetch(Curve(day), 4.125, as_of=AS_OF)


def test_quote_from_before_the_last_decision_cannot_price_the_next_one() -> None:
    now = datetime(2026, 12, 10, 21, tzinfo=UTC)
    assert not run_fed_fetch(Curve(date(2026, 12, 8)), 4.125, as_of=now)


def test_a_valid_bracket_alone_can_estimate_a_late_month_decision() -> None:
    rows = run_fed_fetch(Curve(omit="ZQF27"), 4.125, as_of=AS_OF)
    assert rows and rows[0].meeting_date == date(2027, 1, 27)
    assert all(r.source_date == SESSION for r in rows)


def test_no_gap_before_subsequent_pricing() -> None:
    # March has a meeting in the following month, so its own contract is essential.
    rows = run_fed_fetch(Curve(omit="ZQH27"), 4.125, as_of=AS_OF)
    assert {r.meeting_date for r in rows} == {date(2027, 1, 27)}


def test_missing_first_estimate_preserves_previous_snapshot() -> None:
    # Without the February bracket there are only four days left after January 27.
    assert not run_fed_fetch(Curve(omit="ZQG27"), 4.125, as_of=AS_OF)


@pytest.mark.parametrize("price", [float("nan"), float("inf"), 99.0])
def test_bad_bracket_must_not_seed_later_estimates(price: float) -> None:
    assert not run_fed_fetch(Curve(overrides={"ZQG27": price}), 4.125, as_of=AS_OF)


def test_reject_mixed_price_sessions() -> None:
    class Mixed(Curve):
        def fetch(self, symbols: list[str]) -> list[ContractPrice]:
            quotes = super().fetch(symbols)
            first = quotes[0]
            quotes[0] = ContractPrice(first.symbol, first.contract_month, first.price, AS_OF.date())
            return quotes

    assert not run_fed_fetch(Mixed(), 4.125, as_of=AS_OF)


def test_calendar_requires_a_clock_with_an_offset() -> None:
    with pytest.raises(ValueError):
        run_fed_fetch(Curve(), 4.125, as_of=AS_OF.replace(tzinfo=None))


@pytest.mark.parametrize("price", [95.25, 96.50])
def test_outside_the_50_point_grid_cannot_produce_a_chained_curve(price: float) -> None:
    assert not run_fed_fetch(Curve(overrides={"ZQG27": price}), 4.125, as_of=AS_OF)


def test_quote_expiration_is_not_reset_by_recapturing_it(tmp_path: Path) -> None:
    rows = run_fed_fetch(Curve(date(2026, 12, 14)), 4.125, as_of=AS_OF)
    assert rows
    write_snapshot_files(tmp_path, "FED", rows, "1.2.0", AS_OF, FORWARD)
    for day, expected in ((18, True), (19, False)):
        content = tmp_path / f"day-{day}"
        run(
            snapshots_dir=tmp_path,
            actuals_path=tmp_path / "no.json",
            content_dir=content,
            now_iso=AS_OF.replace(day=day).isoformat(),
        )
        assert (content / "embed").exists() is expected
        assert (content / "briefs").exists() is expected


def test_same_session_as_prior_decision_is_ambiguous() -> None:
    now = datetime(2026, 12, 9, 21, tzinfo=UTC)
    assert not run_fed_fetch(Curve(now.date()), 4.125, as_of=now)


def test_live_cli_does_not_allow_a_historical_year(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sys, "argv", ["main", "--source", "yfinance", "--year", "2026"])
    with pytest.raises(SystemExit) as exc:
        main.main()
    assert exc.value.code == 2


def test_mock_never_writes_to_database(monkeypatch: pytest.MonkeyPatch) -> None:
    writer = Mock(return_value=(0, 0))
    monkeypatch.setattr(main, "write_to_supabase", writer)
    monkeypatch.setenv("RR_DB_URL", "offline")
    monkeypatch.setattr(sys, "argv", ["main", "--source", "mock", "--current-rate", "4", "--write"])
    with pytest.raises(SystemExit) as exc:
        main.main()
    assert exc.value.code == 2
    writer.assert_not_called()


def test_spot_is_not_a_prediction(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    writer = Mock(return_value=(0, 0))
    monkeypatch.setattr(main, "write_to_supabase", writer)
    monkeypatch.setattr(main, "build_fetcher", lambda *_: EcbEstrFetcher(dfr_override=2.50))
    monkeypatch.setenv("RR_DB_URL", "offline")
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "main",
            "--bank",
            "ecb",
            "--source",
            "estr",
            "--write",
            "--json-snapshot-dir",
            str(tmp_path),
        ],
    )
    assert main.main() == 0
    assert "forward odds unavailable" in capsys.readouterr().out
    assert not (tmp_path / "ecb" / "latest.json").exists()
    writer.assert_not_called()


def test_empty_forward_run_has_no_database_effect(monkeypatch: pytest.MonkeyPatch) -> None:
    writer = Mock(return_value=(0, 0))
    monkeypatch.setattr(main, "write_to_supabase", writer)
    monkeypatch.setattr(main, "build_fetcher", lambda *_: Curve())
    monkeypatch.setattr(main, "run_fed_fetch", lambda **_: [])
    monkeypatch.setenv("RR_DB_URL", "offline")
    monkeypatch.setattr(
        sys, "argv", ["main", "--source", "yfinance", "--current-rate", "4", "--write"]
    )
    assert main.main() == 0
    writer.assert_not_called()


@pytest.mark.parametrize("basis", [None, "mock", "spot-anchored — forward odds unavailable"])
def test_nonmarket_rows_are_never_scored_or_embedded(tmp_path: Path, basis: str | None) -> None:
    write_snapshot_files(
        tmp_path,
        "FED",
        [MeetingProbability(date(2027, 1, 27), "Hold", 0, 1, 4.125)],
        "1.2.0",
        AS_OF,
        basis,
    )
    assert load_snapshot(tmp_path, "FED") is None
    assert load_series(tmp_path, "FED") == {}
    content = tmp_path / "content"
    run(
        snapshots_dir=tmp_path,
        actuals_path=tmp_path / "no.json",
        content_dir=content,
        now_iso=AS_OF.isoformat(),
    )
    assert not (content / "embed").exists()
    assert not (content / "briefs").exists()


def test_real_history_has_provenance_and_ends_before_release(tmp_path: Path) -> None:
    meeting = date(2027, 1, 27)
    rows = run_fed_fetch(Curve(), 4.125, as_of=AS_OF)[:5]
    write_snapshot_files(tmp_path, "FED", rows, "1.2.0", AS_OF, FORWARD)
    after = datetime(2027, 1, 27, 19, tzinfo=UTC)
    write_snapshot_files(tmp_path, "FED", rows, "1.2.0", after, FORWARD)
    series = json.loads((tmp_path / "fed" / "series.json").read_text())
    assert series["series"][meeting.isoformat()][0]["estimation_basis"] == FORWARD
    assert len(load_series(tmp_path, "FED")[meeting.isoformat()]) == 5


@pytest.mark.parametrize(
    ("field", "bad"),
    [
        ("probability", 2.2),
        ("probability", float("nan")),
        ("probability", True),
        ("probability", "1.0"),
        ("probability", 0.6),
        ("outcome_delta_bps", 25),
        ("outcome_delta_bps", False),
        ("outcome_label", "<title>Hold</title>"),
        ("post_meeting_rate", float("inf")),
        ("post_meeting_rate", 4.375),
        ("source_date", "2026-12-10"),
        ("source_date", "invalid"),
    ],
)
def test_malformed_runs_never_reach_briefs_embeds_or_history(
    tmp_path: Path, field: str, bad: object
) -> None:
    rows = run_fed_fetch(Curve(), 4.125, as_of=AS_OF)[:5]
    write_snapshot_files(tmp_path, "FED", rows, "1.2.0", AS_OF, FORWARD)
    latest = tmp_path / "fed" / "latest.json"
    data = json.loads(latest.read_text())
    data["rows"][2][field] = bad
    latest.write_text(json.dumps(data))
    series = tmp_path / "fed" / "series.json"
    data = json.loads(series.read_text())
    key = "delta_bps" if field == "outcome_delta_bps" else field
    data["series"]["2027-01-27"][2][key] = bad
    series.write_text(json.dumps(data))
    assert load_series(tmp_path, "FED") == {}
    assert load_snapshot(tmp_path, "FED") is None
    content = tmp_path / "content"
    run(
        snapshots_dir=tmp_path,
        actuals_path=tmp_path / "no.json",
        content_dir=content,
        now_iso=AS_OF.isoformat(),
    )
    assert not (content / "embed").exists()
    assert not (content / "briefs").exists()


def test_single_outcome_cannot_stand_in_for_five_or_contaminate_other_runs(tmp_path: Path) -> None:
    rows = run_fed_fetch(Curve(), 4.125, as_of=AS_OF)[:5]
    write_snapshot_files(tmp_path, "FED", rows, "1.2.0", AS_OF, FORWARD)
    write_snapshot_files(tmp_path, "FED", rows[2:3], "1.2.0", AS_OF.replace(hour=21), FORWARD)
    assert load_snapshot(tmp_path, "FED") is None
    series = load_series(tmp_path, "FED")["2027-01-27"]
    assert len(series) == 5
    assert {datetime.fromisoformat(p.snapshot_at) for p in series} == {AS_OF}


def test_only_history_accepts_legacy_undated_sessions(tmp_path: Path) -> None:
    rows = run_fed_fetch(Curve(), 4.125, as_of=AS_OF)[:5]
    write_snapshot_files(tmp_path, "FED", rows, "1.2.0", AS_OF, FORWARD)
    for name in ("latest", "series"):
        path = tmp_path / "fed" / f"{name}.json"
        data = json.loads(path.read_text())
        for row in data["rows"] if name == "latest" else data["series"]["2027-01-27"]:
            del row["source_date"]
        path.write_text(json.dumps(data))
    assert load_snapshot(tmp_path, "FED") is None
    assert len(load_series(tmp_path, "FED")["2027-01-27"]) == 5


def test_incoherent_anchors_are_not_published(tmp_path: Path) -> None:
    rows = run_fed_fetch(Curve(), 4.125, as_of=AS_OF)
    assert len(rows) >= 10
    write_snapshot_files(tmp_path, "FED", rows, "1.2.0", AS_OF, FORWARD)
    latest = tmp_path / "fed" / "latest.json"
    for index in (0, 5):
        data = json.loads(latest.read_text())
        for row in data["rows"][index : index + 5]:
            row["post_meeting_rate"] -= 0.25
        latest.write_text(json.dumps(data))
        assert load_snapshot(tmp_path, "FED") is None
        write_snapshot_files(tmp_path, "FED", rows, "1.2.0", AS_OF, FORWARD)


@pytest.mark.parametrize("timestamp", [None, datetime(2026, 12, 17), "invalid"])
def test_fetcher_does_not_invent_a_session(
    monkeypatch: pytest.MonkeyPatch, timestamp: object
) -> None:
    from src.fetchers.yfinance_source import YFinanceFetcher

    fake = Mock()
    hist = fake.Ticker.return_value.history.return_value
    hist.empty = False
    hist.index = [Mock(to_pydatetime=Mock(return_value=timestamp))]
    hist.__getitem__ = Mock(return_value=Mock(iloc=[95.875]))
    monkeypatch.setitem(sys.modules, "yfinance", fake)
    assert YFinanceFetcher()._fetch_one("ZQF27.CBT") is None


@pytest.mark.parametrize("published", [None, 4.375])
def test_unconfirmed_policy_anchor_cannot_start_a_live_fetch(
    monkeypatch: pytest.MonkeyPatch, published: float | None
) -> None:
    fetch = Mock()
    monkeypatch.setattr(main, "build_fetcher", lambda *_: Curve())
    monkeypatch.setattr(main, "run_fed_fetch", fetch)
    monkeypatch.setattr(main, "published_midpoint", lambda _: published)
    monkeypatch.setattr(
        sys, "argv", ["main", "--source", "yfinance", "--current-rate", "4.125", "--write"]
    )
    assert main.main() == 0
    fetch.assert_not_called()


def test_reference_expires_at_announcement_and_cannot_be_overridden() -> None:
    from src.fed_fetcher import published_midpoint

    assert published_midpoint(datetime(2026, 12, 10, 4, 59, tzinfo=UTC)) is None
    assert published_midpoint(datetime(2026, 12, 10, 5, tzinfo=UTC)) == 4.125
    assert published_midpoint(datetime(2027, 1, 27, 18, 59, tzinfo=UTC)) == 4.125
    assert published_midpoint(datetime(2027, 1, 27, 19, tzinfo=UTC)) is None
    assert not run_fed_fetch(Curve(), 3.875, as_of=AS_OF)


def test_published_embeds_use_berlin_summer_and_winter_time(tmp_path: Path) -> None:
    for now, expected in (
        (datetime(2026, 5, 20, 22, tzinfo=UTC), "2026-05-21 00:00 CEST"),
        (AS_OF, "2026-12-18 20:00 CET"),
    ):
        rows = run_fed_fetch(Curve(now.date()), 4.125, as_of=now)[:5]
        assert rows
        write_snapshot_files(tmp_path, "FED", rows, "1.3.0", now, FORWARD)
        content = tmp_path / now.date().isoformat()
        run(
            snapshots_dir=tmp_path,
            actuals_path=tmp_path / "no.json",
            content_dir=content,
            now_iso=now.isoformat(),
        )
        assert expected in next((content / "embed").glob("*.svg")).read_text()


def test_scoreboard_uses_instant_order_and_the_actual_decision_hour() -> None:
    from src.diff_engine import SeriesPoint, _day_before_snapshot

    # March 17 in Berlin is still CET, but New York is already on daylight time.
    rows = [
        SeriesPoint("2027-03-17T07:01:00+01:00", "Hold", 0, 0.1),
        SeriesPoint("2027-03-17T06:00:00Z", "Hold", 0, 0.8),
        SeriesPoint("2027-03-17T06:45:00+01:00", "Hold", 0, 0.5),
    ]
    assert _day_before_snapshot(rows, "FED", "2027-03-17") == [rows[1]]


@pytest.mark.parametrize("body", ["{", "null", "[]", '{"bank_code":"FED","series":["bad"]}'])
def test_unreadable_history_does_not_prevent_publication(tmp_path: Path, body: str) -> None:
    feed = tmp_path / "fed"
    feed.mkdir()
    (feed / "series.json").write_text(body)
    assert load_series(tmp_path, "FED") == {}


def test_embed_expires_at_exactly_96_hours(tmp_path: Path) -> None:
    now = datetime(2026, 12, 17, 19, tzinfo=UTC)
    rows = run_fed_fetch(Curve(), 4.125, as_of=now)[:5]
    assert rows
    write_snapshot_files(tmp_path, "FED", rows, "1.3.0", now, FORWARD)
    for hour in (18, 19):
        content = tmp_path / str(hour)
        run(
            snapshots_dir=tmp_path,
            actuals_path=tmp_path / "no.json",
            content_dir=content,
            now_iso=now.replace(day=21, hour=hour).isoformat(),
        )
        assert (content / "embed").exists() is (hour == 18)
