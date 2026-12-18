import { cache } from "react";
import { berlinDate, decisionTimeMs } from "./policy-rates";
import { currentFedCurve, fedHistory, isFedDate, loadJsonHistory, loadJsonSnapshot } from "./snapshots";
import { getSupabase } from "./supabase";
import type { BankCode, MeetingProbabilities, ProbabilitySeries } from "./types";

function hasSupabaseConfig(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

interface LatestProbabilityRow {
  outcome_id: string;
  meeting_id: string;
  label: string;
  delta_bps: number;
  probability: number | null;
  snapshot_at: string | null;
  post_meeting_rate?: number;
  source?: string;
  source_date?: string;
}

interface Forecast {
  meetings: MeetingProbabilities[];
  supabase: "configured" | "missing_env" | "error";
  source: "supabase" | "json_snapshots" | "none";
  version: string | null;
}

async function databaseForecast(): Promise<MeetingProbabilities[]> {
  const supabase = getSupabase();
  const { data: meetings, error: meetingError } = await supabase
    .from("meetings")
    .select("id, meeting_date, central_banks!inner(code)")
    .eq("central_banks.code", "FED")
    .eq("status", "scheduled")
    .gte("meeting_date", berlinDate())
    .order("meeting_date", { ascending: true });
  if (meetingError) throw meetingError;
  if (!meetings?.length) return [];

  const { data: rows, error } = await supabase
    .from("latest_probabilities")
    .select("*")
    .in("meeting_id", meetings.map((m) => m.id));
  if (error) throw error;

  const byMeeting = new Map<string, LatestProbabilityRow[]>();
  for (const row of (rows ?? []) as LatestProbabilityRow[]) {
    const list = byMeeting.get(row.meeting_id) ?? [];
    list.push(row);
    byMeeting.set(row.meeting_id, list);
  }

  const result: MeetingProbabilities[] = [];
  for (const { id, meeting_date } of meetings) {
    const group = byMeeting.get(id);
    const snapshot_at = group?.[0]?.snapshot_at;
    const sourceDate = group?.[0]?.source_date;
    if (!group || !snapshot_at) continue;
    // The view can contain nulls, mixed runs, or no post-meeting rates.
    // Incomplete data falls through to the published JSON, never to zeroes.
    const outcomes = [];
    for (const row of group) {
      if (row.source !== "pipeline" || row.source_date !== sourceDate ||
          row.snapshot_at !== snapshot_at || row.probability == null ||
          row.post_meeting_rate == null) break;
      outcomes.push({
        id: row.outcome_id,
        label: row.label,
        delta_bps: row.delta_bps,
        probability: row.probability,
        post_meeting_rate: row.post_meeting_rate,
      });
    }
    if (outcomes.length !== group.length) continue;
    result.push({
      meeting: { id, bank_code: "FED", meeting_date, status: "scheduled" },
      snapshot_at,
      ...(sourceDate != null && { source_date: sourceDate }),
      outcomes: outcomes.sort((a, b) => a.delta_bps - b.delta_bps),
    });
  }
  return currentFedCurve(result);
}

/** Share one read between metadata, page and context within a server render.
 * The next request still checks the current release and freshness cutoffs. */
export const getFedForecast = cache(async (): Promise<Forecast> => {
  let supabase: Forecast["supabase"] = "missing_env";
  if (hasSupabaseConfig()) {
    try {
      const meetings = await databaseForecast();
      supabase = "configured";
      if (meetings.length) return { meetings, supabase, source: "supabase", version: null };
    } catch {
      supabase = "error";
    }
  }
  const snapshot = await loadJsonSnapshot();
  return snapshot
    ? { ...snapshot, supabase, source: "json_snapshots" }
    : { meetings: [], supabase, source: "none", version: null };
});

export async function getFedProbabilities(): Promise<MeetingProbabilities[]> {
  return (await getFedForecast()).meetings;
}

export async function getProbabilities(bank: BankCode): Promise<MeetingProbabilities[]> {
  // ECB data is a calendar and published policy rates only.
  return bank === "FED" ? getFedProbabilities() : [];
}

/** Calendar links use a stable date even when a database run has UUIDs. */
function matchesMeeting({ meeting }: MeetingProbabilities, id: string) {
  return meeting.id === id || `FED-${meeting.meeting_date}` === id;
}

export async function getMeetingContext(meetingId: string) {
  const meetings = await getFedProbabilities();
  const index = meetings.findIndex((m) => matchesMeeting(m, meetingId));
  return {
    prior: index > 0 ? meetings[index - 1] : null,
    next: index >= 0 ? meetings[index + 1] ?? null : null,
  };
}

/** Only current data belongs in a forecast or preview. History is read separately. */
export async function getMeetingById(meetingId: string): Promise<MeetingProbabilities | null> {
  if (meetingId.startsWith("ECB-")) return null;
  const meetings = await getFedProbabilities();
  return meetings.find((m) => matchesMeeting(m, meetingId)) ?? null;
}

interface HistoryOutcome {
  id: string;
  label: string;
  delta_bps: number;
  meetings: { meeting_date: string };
}

/**
 * Fetch historical probability time series for a given meeting.
 *
 * Returns one series per outcome, each containing chronologically-sorted
 * (snapshot_at, probability) points over the requested window.
 * Falls back to empty array if Supabase is unconfigured or errors.
 */
export async function getMeetingHistory(
  meetingId: string,
  windowDays = 60,
): Promise<ProbabilitySeries[]> {
  if (meetingId.startsWith("ECB-")) return [];
  if (meetingId.startsWith("FED-") || !hasSupabaseConfig()) {
    return loadJsonHistory(meetingId, windowDays);
  }

  try {
    const supabase = getSupabase();
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString();

    // 1. Get all outcomes for this meeting (we need labels + delta_bps)
    const { data: outcomes, error: oErr } = await supabase
      .from("outcomes")
      .select("id, label, delta_bps, meetings!inner(meeting_date, central_banks!inner(code))")
      .eq("meeting_id", meetingId)
      .eq("meetings.central_banks.code", "FED")
      .order("delta_bps", { ascending: true });
    if (oErr || !outcomes?.length) return [];

    const definitions = outcomes as unknown as HistoryOutcome[];
    const date = definitions[0].meetings.meeting_date;
    if (!isFedDate(date)) return [];
    const release = new Date(decisionTimeMs("FED", date)).toISOString();
    const byId = new Map(definitions.map((o) => [o.id, o]));
    const { data: snaps, error: sErr } = await supabase
      .from("probability_snapshots")
      .select("outcome_id, snapshot_at, probability, source")
      .in("outcome_id", [...byId.keys()])
      .in("source", ["pipeline", "backfill"])
      .gte("snapshot_at", since)
      .lte("snapshot_at", new Date().toISOString())
      .lt("snapshot_at", release)
      .order("snapshot_at", { ascending: true });
    if (sErr || !snaps) return [];

    const rows = snaps.flatMap((snap) => {
      const outcome = byId.get(snap.outcome_id);
      if (!outcome) return [];
      return [{ ...snap, label: outcome.label, delta_bps: outcome.delta_bps }];
    });
    return fedHistory(date, rows, windowDays, "database");
  } catch {
    return [];
  }
}
