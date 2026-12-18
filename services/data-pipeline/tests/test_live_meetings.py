"""Upcoming decision dates, including mismatched US and European DST weeks."""

import sys
from datetime import UTC, date, datetime

import pytest

from src import main
from src.ecb_fetcher import run_ecb_fetch
from src.fed_fetcher import run_fed_fetch
from src.fetchers.base import ContractPrice
from src.fetchers.yfinance_source import parse_contract_month


class RecordingFetcher:
    def __init__(self) -> None:
        self.symbols: list[str] = []

    def fetch(self, symbols: list[str]) -> list[ContractPrice]:
        self.symbols = symbols
        return []


@pytest.mark.parametrize(
    ("bank", "instant", "first"),
    [
        ("fed", "2026-12-09T18:59:59", "ZQZ26"),
        ("fed", "2026-12-09T19:00:00", "ZQF27"),
        ("fed", "2026-12-31T23:10:00", "ZQF27"),
        ("fed", "2027-03-17T17:59:59", "ZQH27"),
        ("fed", "2027-03-17T18:00:00", "ZQJ27"),
        ("ecb", "2026-12-17T13:14:59", "ESTR_Z26"),
        ("ecb", "2026-12-17T13:15:00", "ESTR_G27"),
        ("ecb", "2027-07-22T12:14:59", "ESTR_N27"),
        ("ecb", "2027-07-22T12:15:00", "ESTR_U27"),
    ],
)
def test_never_request_expired_contracts(bank: str, instant: str, first: str) -> None:
    now = datetime.fromisoformat(instant).replace(tzinfo=UTC)
    source = RecordingFetcher()
    if bank == "fed":
        run_fed_fetch(source, 4.125, as_of=now)
    else:
        run_ecb_fetch(source, 2.50, as_of=now)
    assert source.symbols[0] == first


def test_revised_fed_calendar_has_no_october_or_december_decision() -> None:
    class FlatCurve:
        def fetch(self, symbols: list[str]) -> list[ContractPrice]:
            return [
                ContractPrice(sym, parse_contract_month(sym), 95.875, date(2026, 12, 17))
                for sym in symbols
            ]

    rows = run_fed_fetch(FlatCurve(), 4.125, as_of=datetime(2026, 12, 18, tzinfo=UTC))
    assert sorted({row.meeting_date.isoformat() for row in rows}) == [
        "2027-01-27",
        "2027-03-17",
        "2027-04-28",
        "2027-06-09",
        "2027-07-28",
        "2027-09-15",
        "2027-11-17",
    ]


def test_ecb_policy_calendar_only() -> None:
    source = RecordingFetcher()
    run_ecb_fetch(source, 2.50, as_of=datetime(2026, 12, 18, tzinfo=UTC))
    assert source.symbols == [f"ESTR_{code}27" for code in "GHJMNUVZ"]


@pytest.mark.parametrize(("source", "year"), [("mock", 2026), ("yfinance", None)])
def test_cli_default_only_pins_mock_data(
    monkeypatch: pytest.MonkeyPatch, source: str, year: int | None
) -> None:
    calls: list[dict[str, object]] = []

    def record(**kwargs: object) -> list[object]:
        calls.append(kwargs)
        return []

    monkeypatch.setattr(main, "build_fetcher", lambda *_: RecordingFetcher())
    monkeypatch.setattr(main, "published_midpoint", lambda _: 4.125)
    monkeypatch.setattr(main, "run_fed_fetch", record)
    monkeypatch.setattr(
        sys, "argv", ["main", "--bank", "fed", "--current-rate", "4.125", "--source", source]
    )
    assert main.main() == 0
    assert calls[0]["year"] == year


def test_missing_calendar_does_not_recycle_past_meetings() -> None:
    source = RecordingFetcher()
    with pytest.raises(FileNotFoundError):
        run_fed_fetch(source, 4.125, as_of=datetime(2099, 12, 31, tzinfo=UTC))
    assert not source.symbols
