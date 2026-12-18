import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./policy-rates") return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { computeMovements } = await import("../src/lib/movement.ts");

const point = (snapshot_at, probability) => ({ snapshot_at, probability });
const hold = (...series) => ({ label: "Hold", series });
const latest = point("2026-12-18T21:00:00Z", 0.75);

test("one run or multiple runs on the same Berlin day have no daily comparison", () => {
  for (const history of [
    undefined, [], [hold()], [hold(latest)],
    [hold(point("2026-12-17T23:15:00Z", 0.25), latest)],
  ]) {
    assert.equal(computeMovements(history, latest.snapshot_at), null);
  }
});

test("the last run must match the displayed capture, even with unsorted records", () => {
  const history = [hold(latest, point("2026-12-16T21:00:00Z", 0.25))];
  for (const timestamp of ["2026-12-18T20:59:59Z", "2026-12-18T21:00:01Z", "invalid"]) {
    assert.equal(computeMovements(history, timestamp), null);
  }
  const result = computeMovements(history, "2026-12-18T22:00:00+01:00");
  assert.equal(result.windowDays, 2);
  assert.equal(result.byLabel.Hold.deltaPp, 50);
  assert.equal(history[0].series[0], latest);
});

test("different offsets sort by instant, and Berlin midnight changes the day", () => {
  const yesterday = point("2026-12-18T00:55:00+02:00", 0.5);
  const today = point("2026-12-17T23:05:00Z", 0.5);
  const result = computeMovements([hold(today, yesterday)], today.snapshot_at);
  assert.equal(result.windowDays, 1);
  assert.equal(result.byLabel.Hold.deltaPp, 0);
});

for (const [season, earlier, cutoff, after, end] of [
  ["spring", "2027-03-21T12:00:00Z", "2027-03-22T12:00:00Z", "2027-03-22T12:30:00Z", "2027-03-29T11:00:00Z"],
  ["fall", "2027-10-24T11:00:00Z", "2027-10-25T11:00:00Z", "2027-10-25T11:30:00Z", "2027-11-01T12:00:00Z"],
]) {
  test("the seven-day Berlin cutoff keeps the same wall time across " + season + " DST", () => {
    const history = [hold(point(earlier, 0.125), point(cutoff, 0.25), point(after, 0.5), point(end, 0.75))];
    const result = computeMovements(history, end);
    assert.equal(result.byLabel.Hold.baselineProbability, 0.25);
    assert.equal(result.windowDays, 7);
  });
}

test("a gap reports the actual days and mixed windows have no shared day count", () => {
  const first = hold(point("2026-12-09T21:00:00Z", 0.25), point("2026-12-13T21:00:00Z", 0.5), latest);
  const second = { label: "-25bp", series: [point("2026-12-16T21:00:00Z", 0.5), latest] };
  const result = computeMovements([first, second], latest.snapshot_at);
  assert.equal(result.byLabel.Hold.windowDays, 9);
  assert.equal(result.byLabel["-25bp"].windowDays, 2);
  assert.equal(result.windowDays, null);
});
