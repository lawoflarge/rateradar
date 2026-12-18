/**
 * Git-as-DB snapshot loader.
 *
 * The pipeline cron writes a JSON snapshot per run to
 * `services/data-pipeline/snapshots/<bank>/latest.json` and commits it back
 * to the repo. The web reads these files as a fallback when Supabase is empty
 * or unreachable (the free tier pauses inactive projects).
 *
 * Two read paths:
 *   1. Local filesystem (dev, or when Vercel deploys from repo root).
 *   2. GitHub raw URL (production, when apps/web is the Vercel root dir and
 *      the snapshots dir is not bundled).
 *
 * Cached for 5 minutes via Next's `fetch` cache to keep cost low.
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import {
  decisionTimeMs, fedDecisionWindow, forecastStartingRate, newYorkDate, newYorkMidnight,
  publishedFedMidpoint, upcomingFedDecisions,
} from "./policy-rates";
import type {
  BankCode,
  MeetingProbabilities,
  Outcome,
  ProbabilitySeries,
} from "./types";

interface SnapshotRow {
  meeting_date: string;
  source_date?: string;
  estimation_basis?: string;
  outcome_label: string;
  outcome_delta_bps: number;
  probability: number;
  post_meeting_rate: number;
}

interface SnapshotFile {
  bank_code: string;
  snapshot_at: string;
  methodology_version?: string;
  source_date?: string;
  estimation_basis?: string;
  rows: SnapshotRow[];
}

const REPO_OWNER = "lawoflarge";
const REPO_NAME = "rateradar";
const REPO_BRANCH = "main";

// Turbopack flags `process.cwd()` joins as non-statically-analyzable.
// That's fine. The path is intentionally runtime, since the same code path
// supports both dev (monorepo cwd) and prod (apps/web build root).
const candidateLocalPaths = (bankLower: string) => [
  path.resolve(
    /* turbopackIgnore: true */ process.cwd(),
    "../../services/data-pipeline/snapshots",
    bankLower,
    "latest.json",
  ),
  path.resolve(
    /* turbopackIgnore: true */ process.cwd(),
    "services/data-pipeline/snapshots",
    bankLower,
    "latest.json",
  ),
];

function rawGithubUrl(bankLower: string): string {
  return `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}/services/data-pipeline/snapshots/${bankLower}/latest.json`;
}

async function readLocal(bankLower: string): Promise<SnapshotFile | null> {
  for (const p of candidateLocalPaths(bankLower)) {
    try {
      const txt = await fs.readFile(p, "utf-8");
      return JSON.parse(txt) as SnapshotFile;
    } catch {
      // try next path
    }
  }
  return null;
}

async function readRemote(bankLower: string): Promise<SnapshotFile | null> {
  try {
    const res = await fetch(rawGithubUrl(bankLower), {
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    return (await res.json()) as SnapshotFile;
  } catch {
    return null;
  }
}

// Allow for a weekend and one missed business day of twice-daily publication.
const MAX_SNAPSHOT_AGE = 4 * 86_400_000;

/** A session dated Monday can be used through Friday in New York. */
function quoteExpiresAt(sourceDate: string): number {
  const fifthDay = new Date(Date.parse(sourceDate) + 5 * 86_400_000).toISOString().slice(0, 10);
  return newYorkMidnight(fifthDay);
}

/** A calculation expires with its first release, capture or original quote. */
export function forecastExpiresAt(meetings: MeetingProbabilities[]): number {
  if (!meetings.length) return 0;
  let expires = Infinity;
  for (const { meeting, snapshot_at, source_date } of meetings) {
    if (!source_date || !isCalendarDate(source_date)) return 0;
    expires = Math.min(
      expires,
      decisionTimeMs("FED", meeting.meeting_date),
      Date.parse(snapshot_at) + MAX_SNAPSHOT_AGE,
      quoteExpiresAt(source_date),
    );
  }
  return expires;
}

export function forecastCacheControl(meetings: MeetingProbabilities[], maxSeconds = 300) {
  const now = Date.now();
  const { last, next } = fedDecisionWindow(now);
  if (last && meetings.some((m) => Date.parse(m.snapshot_at) < last.at)) return "no-store";
  const expires = Math.min(
    now + maxSeconds * 1000, next?.at ?? Infinity,
    meetings.length ? forecastExpiresAt(meetings) : Infinity,
  );
  const seconds = Math.floor((expires - now) / 1000);
  return seconds > 0 ? `public, max-age=0, s-maxage=${seconds}, must-revalidate` : "no-store";
}

type DistributionRow = Pick<Outcome, "delta_bps" | "probability" | "label"> &
  Partial<Pick<Outcome, "post_meeting_rate">>;

/** Match the pipeline's five outcomes, including zero-probability rows. */
function isDistribution(rows: DistributionRow[], withRates: boolean) {
  const deltas = new Set(rows.map((row) => row.delta_bps));
  if (rows.length !== 5 || ![-50, -25, 0, 25, 50].every((delta) => deltas.has(delta))) return false;
  const hold = rows.find((row) => row.delta_bps === 0)?.post_meeting_rate;
  if (!rows.every(({ label, probability, delta_bps, post_meeting_rate: rate }) =>
    label === (delta_bps === 0 ? "Hold" : (delta_bps > 0 ? "+" : "") + delta_bps + "bp") &&
    Number.isFinite(probability) &&
    probability >= 0 && probability <= 1 &&
    (!withRates || (typeof rate === "number" && typeof hold === "number" &&
      Math.abs(rate - hold - delta_bps / 100) < 0.000001))
  )) return false;
  // The database rounds each probability to four decimal places.
  return Math.abs(rows.reduce((sum, o) => sum + o.probability, 0) - 1) <= 0.00005 * rows.length;
}

function isCalendarDate(date: string) {
  return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString() === date + "T00:00:00.000Z";
}

export function isFedDate(date: string) {
  return isCalendarDate(date) &&
    (!/^202[67]-/.test(date) || upcomingFedDecisions(date).includes(date));
}

function isTimestamp(value: string) {
  return typeof value === "string" && isCalendarDate(value.slice(0, 10)) &&
    /(Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value));
}

function validQuoteDate(sourceDate: string, capturedAt: number, asOf: number): boolean {
  const { last } = fedDecisionWindow(asOf);
  return isCalendarDate(sourceDate) && sourceDate <= newYorkDate(capturedAt) &&
    (!last || sourceDate > last.date) && asOf < quoteExpiresAt(sourceDate);
}

/** Publish only a consecutive prefix of one run, starting at the next release. */
export function currentFedCurve(candidates: MeetingProbabilities[]): MeetingProbabilities[] {
  const now = Date.now();
  const { last } = fedDecisionWindow(now);
  const schedule = upcomingFedDecisions();
  let expected = publishedFedMidpoint(now);
  const result: MeetingProbabilities[] = [];
  for (const candidate of candidates) {
    const { meeting, outcomes, snapshot_at, source_date } = candidate;
    const capturedAt = Date.parse(snapshot_at);
    if (meeting.meeting_date !== schedule[result.length] ||
        meeting.bank_code !== "FED" || meeting.status !== "scheduled" ||
        !isTimestamp(snapshot_at) || capturedAt > now || now - capturedAt >= MAX_SNAPSHOT_AGE ||
        (last && capturedAt < last.at) ||
        (result.length && (capturedAt !== Date.parse(result[0].snapshot_at) ||
          source_date !== result[0].source_date)) ||
        !source_date || !validQuoteDate(source_date, capturedAt, now) ||
        !isDistribution(outcomes, true)) break;
    const hold = forecastStartingRate(candidate);
    // Allow four-decimal database rounding of the probabilities and rates.
    if (expected !== null && Math.abs(hold - expected) > 0.0002) break;
    expected = hold + outcomes.reduce((sum, o) => sum + o.delta_bps * o.probability, 0) / 100;
    result.push(candidate);
  }
  return result;
}

export async function loadJsonSnapshot() {
  const bank = "FED";
  const file = (await readLocal("fed")) ?? (await readRemote("fed"));
  if (file?.bank_code !== bank || typeof file.estimation_basis !== "string" ||
      !file.estimation_basis.startsWith("forward-implied") || !Array.isArray(file.rows)) return null;
  if (!isTimestamp(file.snapshot_at) || (file.source_date != null &&
      !validQuoteDate(file.source_date, Date.parse(file.snapshot_at), Date.now()))) return null;

  const grouped = new Map<string, SnapshotRow[]>();
  for (const row of file.rows) {
    if (!row || !isFedDate(row.meeting_date)) return null;
    if (file.source_date != null && row.source_date != null && row.source_date !== file.source_date) return null;
    if (row.estimation_basis != null && (typeof row.estimation_basis !== "string" ||
        !row.estimation_basis.startsWith("forward-implied"))) return null;
    const list = grouped.get(row.meeting_date) ?? [];
    list.push(row);
    grouped.set(row.meeting_date, list);
  }

  const result: MeetingProbabilities[] = [];
  for (const [meetingDate, rows] of grouped) {
    const sourceDate = rows[0].source_date ?? file.source_date;
    if (rows.some((row) => (row.source_date ?? file.source_date) !== sourceDate)) return null;
    rows.sort((a, b) => a.outcome_delta_bps - b.outcome_delta_bps);
    const outcomes: Outcome[] = rows.map((r) => ({
      id: `${bank}-${meetingDate}-${r.outcome_delta_bps}`,
      label: r.outcome_label,
      delta_bps: r.outcome_delta_bps,
      probability: r.probability,
      post_meeting_rate: r.post_meeting_rate,
    }));

    result.push({
      meeting: {
        id: `${bank}-${meetingDate}`,
        bank_code: bank,
        meeting_date: meetingDate,
        status: "scheduled",
      },
      snapshot_at: file.snapshot_at,
      ...(sourceDate != null && { source_date: sourceDate }),
      outcomes,
    });
  }

  const meetings = currentFedCurve(
    result.sort((a, b) => a.meeting.meeting_date.localeCompare(b.meeting.meeting_date)),
  );
  if (!meetings.length) return null;
  return { meetings, version: file.methodology_version ?? null };
}

/**
 * Synthetic meeting ID format used by the JSON fallback: `<BANK>-<YYYY-MM-DD>`.
 * Real Supabase UUIDs and JSON IDs can both flow through the meeting detail
 * page; the JSON loaders only resolve the synthetic form.
 */
function parseSyntheticId(
  meetingId: string,
): { bank: BankCode; meetingDate: string } | null {
  const m = meetingId.match(/^(FED|ECB)-(\d{4}-\d{2}-\d{2})$/);
  if (!m) return null;
  return { bank: m[1] as BankCode, meetingDate: m[2] };
}

interface SeriesFile {
  bank_code: string;
  series: Record<
    string,
    Array<{
      snapshot_at: string;
      outcome_label: string;
      estimation_basis?: string;
      source?: string;
      source_date?: string;
      delta_bps: number;
      probability: number;
      post_meeting_rate: number;
    }>
  >;
}

async function readLocalSeries(bankLower: string): Promise<SeriesFile | null> {
  const candidates = [
    path.resolve(
      /* turbopackIgnore: true */ process.cwd(),
      "../../services/data-pipeline/snapshots",
      bankLower,
      "series.json",
    ),
    path.resolve(
      /* turbopackIgnore: true */ process.cwd(),
      "services/data-pipeline/snapshots",
      bankLower,
      "series.json",
    ),
  ];
  for (const p of candidates) {
    try {
      const txt = await fs.readFile(p, "utf-8");
      return JSON.parse(txt) as SeriesFile;
    } catch {
      // try next
    }
  }
  return null;
}

async function readRemoteSeries(bankLower: string): Promise<SeriesFile | null> {
  try {
    const url = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}/services/data-pipeline/snapshots/${bankLower}/series.json`;
    const res = await fetch(url, { next: { revalidate: 300 } });
    if (!res.ok) return null;
    return (await res.json()) as SeriesFile;
  } catch {
    return null;
  }
}

interface HistoryObservation extends DistributionRow {
  outcome_id: string;
  snapshot_at: string;
  source?: string;
  estimation_basis?: string;
  source_date?: string;
}

// The original 31 JSON runs used a mock feed. The first forward-implied
// archive was published with methodology 1.2.0 on June 2, 2026.
const FIRST_FORWARD_RUN = Date.parse("2026-06-02T23:11:04Z");

export function fedHistory(
  meetingDate: string,
  rows: HistoryObservation[],
  windowDays: number,
  origin: "json" | "database",
): ProbabilitySeries[] {
  if (!isFedDate(meetingDate)) return [];
  const now = Date.now();
  const start = now - windowDays * 86_400_000;
  const release = decisionTimeMs("FED", meetingDate);
  const runs = new Map<number, HistoryObservation[]>();
  for (const row of rows) {
    if (!isTimestamp(row.snapshot_at)) continue;
    const instant = Date.parse(row.snapshot_at);
    if (instant < start || instant > now || instant >= release) continue;
    if (origin === "json" && instant < FIRST_FORWARD_RUN && !row.estimation_basis) continue;
    const run = runs.get(instant) ?? [];
    run.push(row);
    runs.set(instant, run);
  }

  const byOutcome = new Map<number, ProbabilitySeries>();
  for (const [capturedAt, run] of [...runs].sort(([a], [b]) => a - b)) {
    const sourceDate = run[0].source_date;
    if (sourceDate != null && !validQuoteDate(sourceDate, capturedAt, capturedAt)) continue;
    if (run.some(({ source, source_date, estimation_basis }) => {
      if (source_date !== sourceDate) return true;
      if (origin === "database" || source != null) {
        if (source !== "pipeline" && source !== "backfill") return true;
      }
      return estimation_basis != null &&
        (typeof estimation_basis !== "string" || !estimation_basis.startsWith("forward-implied"));
    })) continue;
    if (!isDistribution(run, origin === "json")) continue;
    for (const { outcome_id, label, delta_bps, snapshot_at, probability } of run) {
      const slot = byOutcome.get(delta_bps) ?? { outcome_id, label, delta_bps, series: [] };
      slot.series.push({ snapshot_at, probability });
      byOutcome.set(delta_bps, slot);
    }
  }
  return [...byOutcome.values()].sort((a, b) => a.delta_bps - b.delta_bps);
}

export async function loadJsonHistory(
  meetingId: string,
  windowDays: number,
): Promise<ProbabilitySeries[]> {
  const parsed = parseSyntheticId(meetingId);
  if (parsed?.bank !== "FED") return [];
  const series = (await readLocalSeries("fed")) ?? (await readRemoteSeries("fed"));
  if (series?.bank_code !== parsed.bank || !series.series) return [];
  const points = series.series[parsed.meetingDate];
  if (!Array.isArray(points) || points.some((point) => !point)) return [];
  const rows = points.map((point) => ({
    ...point,
    outcome_id: `${meetingId}-${point.delta_bps}`,
    label: point.outcome_label,
  }));
  return fedHistory(parsed.meetingDate, rows, windowDays, "json");
}
