import assert from "node:assert/strict";
import test from "node:test";
import { comparePercentages } from "../src/lib/percentage-points.ts";

test("eight points can mean a 20 percent change", () => {
  assert.deepEqual(comparePercentages(40, 48), { points: 8, relativePercent: 20 });
  assert.deepEqual(comparePercentages(60, 48), { points: -12, relativePercent: -20 });
  assert.deepEqual(comparePercentages(13.4, 13.5)?.points, 0.1);
});

test("a zero start has no relative change, even when unchanged", () => {
  assert.deepEqual(comparePercentages(0, 8), { points: 8, relativePercent: null });
  assert.deepEqual(comparePercentages(0, 0), { points: 0, relativePercent: null });
  assert.deepEqual(comparePercentages(100, 0), { points: -100, relativePercent: -100 });
});

test("both probabilities must be in range and accurate to tenths", () => {
  for (const invalid of [-1, 100.1, NaN, Infinity, 0.01]) {
    assert.equal(comparePercentages(invalid, 40), null);
    assert.equal(comparePercentages(40, invalid), null);
  }
});

test("all 1,001 supported tenths work in either direction", () => {
  for (let i = 0; i <= 1000; i++) {
    const value = i / 10;
    assert.equal(comparePercentages(0, value)?.points, value);
    assert.deepEqual(comparePercentages(value, value), {
      points: 0, relativePercent: value > 0 ? 0 : null,
    });
  }
});
