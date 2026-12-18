/**
 * Movement helpers for the probability tables.
 *
 * "Movement" is how an outcome's probability has shifted over a recent
 * window. We surface it inline so the historical-tracking value prop shows
 * on first paint, not only after the reader scrolls to the history chart.
 */

import { DASHBOARD_TIME_ZONE, berlinDate } from "./policy-rates";
import type { ProbabilitySeries } from "./types";

export interface OutcomeMovement {
  /** Probability change in percentage points (current minus baseline). */
  deltaPp: number;
  /** Days the baseline is from (informational; clamped to available data). */
  windowDays: number;
  /** Baseline probability used for the comparison. */
  baselineProbability: number;
}

export interface Movements {
  /** A shared header is accurate only if every displayed comparison spans the same days. */
  windowDays: number | null;
  byLabel: Record<string, OutcomeMovement>;
}

const berlinClock = new Intl.DateTimeFormat("en-US", {
  timeZone: DASHBOARD_TIME_ZONE,
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  fractionalSecondDigits: 3,
});

// Compare calendar dates independently of the 23- or 25-hour intervals between them.
function berlinDay(instant: number): number {
  return Date.parse(berlinDate(new Date(instant))) / 86_400_000;
}

export function computeMovements(
  history: ProbabilitySeries[] | undefined,
  snapshotAt: string,
  windowDays = 7,
): Movements | null {
  const captured = Date.parse(snapshotAt);
  if (!history?.length || !Number.isFinite(captured)) return null;

  const today = berlinDay(captured);
  const cutoffDay = today - windowDays;
  const cutoffTime = berlinClock.format(captured);
  const byLabel: Record<string, OutcomeMovement> = {};
  const spans = new Set<number>();

  for (const { label, series } of history) {
    if (series.length < 2) continue;
    const points = series.map((p) => ({ at: Date.parse(p.snapshot_at), probability: p.probability }));
    if (points.some((p) => !Number.isFinite(p.at))) continue;
    points.sort((a, b) => a.at - b.at);
    const latest = points[points.length - 1];
    if (latest.at !== captured) continue;

    // Match the native app's cutoff at the same local clock time one week earlier.
    const baseline = points.findLast(({ at }) => {
      const day = berlinDay(at);
      return day < cutoffDay || (day === cutoffDay && berlinClock.format(at) <= cutoffTime);
    }) ?? points[0];
    const days = today - berlinDay(baseline.at);
    if (days < 1) continue;
    spans.add(days);
    byLabel[label] = {
      deltaPp: (latest.probability - baseline.probability) * 100,
      windowDays: days,
      baselineProbability: baseline.probability,
    };
  }

  if (!spans.size) return null;
  return { windowDays: spans.size === 1 ? [...spans][0] : null, byLabel };
}

/**
 * Tone for a probability move. A move toward an outcome (positive delta) is
 * "stronger" for that outcome; negative is "weaker". The arrow direction is
 * always tied to the sign, regardless of whether the outcome itself is
 * hawkish or dovish.
 */
export function formatDelta(deltaPp: number): {
  sign: "up" | "down" | "flat";
  label: string;
} {
  const rounded = Math.round(deltaPp * 10) / 10;
  if (rounded === 0) return { sign: "flat", label: "0.0pp" };
  if (rounded > 0) return { sign: "up", label: `+${rounded.toFixed(1)}pp` };
  return { sign: "down", label: `${rounded.toFixed(1)}pp` };
}
