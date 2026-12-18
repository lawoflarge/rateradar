import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { registerHooks } from "node:module";
import test from "node:test";

// Resolve the same TypeScript imports as Next without starting the app.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/server") return next("next/server.js", context);
    // The sitemap needs only image IDs from the React component.
    if (specifier === "@/components/AppScreenshot") {
      return next("data:text/javascript,export const screenshots = {};", context);
    }
    if (specifier.startsWith("@/")) {
      return next(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    }
    if (context.parentURL?.endsWith(".ts") && specifier.startsWith("./")) {
      return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});

const { default: sitemap } = await import("../src/app/sitemap.ts");
const { GET: status } = await import("../src/app/api/status/route.ts");
const { GET: probabilities } = await import("../src/app/api/[bank]/probabilities/route.ts");
const { getMeetingById, getMeetingHistory } = await import("../src/lib/data.ts");
const policy = await import("../src/lib/policy-rates.ts");
const { forecastExpiresAt } = await import("../src/lib/snapshots.ts");
const getBank = async (bank) => (await probabilities(null, { params: Promise.resolve({ bank }) })).json();

// Only these synthetic fixtures are available. No live database, files or network.
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const timestamp = "2026-12-17T22:40:00+00:00";
const meetingDate = "2027-01-27";
const rowsFor = (date, rate = policy.CURRENT_POLICY_RATES.FED) => [-50, -25, 0, 25, 50].map((delta, i) => ({
  meeting_date: date, outcome_label: delta === 0 ? "Hold" : (delta > 0 ? "+" : "") + delta + "bp",
  outcome_delta_bps: delta, probability: [0, 0.25, 0.75, 0, 0][i],
  post_meeting_rate: rate + delta / 100,
}));
const row = rowsFor(meetingDate)[2];
const fed = { bank_code: "FED", source_date: "2026-12-17", snapshot_at: timestamp, methodology_version: "test",
  estimation_basis: "forward-implied (test)", rows: rowsFor(meetingDate) };

const pastMeeting = "2026-12-09";
const before = pastMeeting + "T18:59:59Z";
const release = pastMeeting + "T19:00:00Z";
const after = pastMeeting + "T19:00:01Z";
const historyRun = (snapshot_at, extra = {}) => rowsFor(pastMeeting).map((r) => ({
  ...r, snapshot_at, delta_bps: r.outcome_delta_bps, ...extra,
}));

function fixture(t, snapshot, now = "2026-12-17T23:05:00Z") {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(now) });
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 404 }));
  t.mock.method(fs, "readFile", async (path) => {
    if (path.endsWith("/fed/latest.json")) return JSON.stringify(snapshot);
    if (path.endsWith("/ecb/latest.json")) return JSON.stringify({ ...fed, bank_code: "ECB" });
    if (path.endsWith("/series.json")) return JSON.stringify({
      bank_code: path.endsWith("/fed/series.json") ? "FED" : "ECB",
      series: { [pastMeeting]: [
        ...historyRun(before), ...historyRun(release), ...historyRun(after),
        ...historyRun("2026-12-08T17:00:00Z", { estimation_basis: "mock" }),
        ...historyRun("2026-12-08T18:00:00Z", { probability: null }),
        ...historyRun("2026-12-08T19:00:00Z").slice(1),
        ...historyRun("2026-12-08T20:00:00Z", { probability: 0.8 }),
        ...historyRun("2026-12-08T21:00:00Z", { source_date: "2026-12-09" }),
        ...historyRun("2026-12-08T22:00:00Z", { source_date: "2026-12-02" }),
      ] },
    });
    throw new Error("Missing test fixture");
  });
}

test("expired rows cannot reappear as demo meetings or a healthy status", async (t) => {
  fixture(t, { ...fed, rows: rowsFor(pastMeeting) });
  assert.equal((await getBank("fed")).data.length, 0);
  assert.equal(await getMeetingById("fed-2026-04-29"), null);
  assert.equal(await getMeetingById("FED-" + pastMeeting), null);
  const res = await status();
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.equal(body.data_source, "none");
  assert.equal(body.latest_snapshot_at, null);
  assert.equal(body.snapshots.fed, null);
});

test("JSON history keeps only coherent observations strictly before the release", async (t) => {
  fixture(t, null);
  const series = await getMeetingHistory("FED-" + pastMeeting);
  assert.equal(series.length, 5);
  for (const outcome of series) assert.deepEqual(outcome.series.map((p) => p.snapshot_at), [before]);
  fs.readFile.mock.mockImplementation(async () => JSON.stringify({
    bank_code: "FED",
    series: { [pastMeeting]: [
      ...historyRun("2026-06-02T20:48:03+00:00"), ...historyRun("2026-06-02T23:11:04+00:00"),
    ] },
  }));
  const older = await getMeetingHistory("FED-" + pastMeeting, 365);
  assert.equal(older.length, 5);
  assert.deepEqual(older[0].series.map((p) => p.snapshot_at), ["2026-06-02T23:11:04+00:00"]);
});

test("a valid Fed forecast keeps its original timestamp on every read path", async (t) => {
  fixture(t, fed);
  const result = await getBank("fed");
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].snapshot_at, timestamp);
  assert.deepEqual(await getMeetingById("FED-" + meetingDate), result.data[0]);
  const res = await status();
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data_source, "json_snapshots");
  assert.equal(body.latest_snapshot_at, timestamp);
  assert.deepEqual(body.snapshots.fed, { at: timestamp, version: "test" });
});

test("ECB calendar rows are never forecasts, even if the Fed file is missing", async (t) => {
  fixture(t, null);
  assert.deepEqual(await getBank("fed"), { bank: "FED", data: [] });
  assert.deepEqual(await getBank("ecb"), { bank: "ECB", data: [] });
  assert.equal(await getMeetingById("ECB-2026-12-18"), null);
  assert.deepEqual(await getMeetingHistory("ECB-2026-12-17"), []);
  assert.equal((await status()).status, 503);
});

for (const [name, invalid] of Object.entries({
  "undated run": { source_date: undefined },
  "wrong policy anchor": { rows: rowsFor(meetingDate, 3.875) },
  "missing timestamp": { snapshot_at: null },
  "unspecified time zone": { snapshot_at: "2026-12-17T22:40:00" },
  "missing post-meeting rate": { rows: fed.rows.map((r) => ({ ...r, post_meeting_rate: null })) },
  "missing outcome": { rows: fed.rows.slice(1) },
  "incoherent rates": { rows: fed.rows.map((r) => ({ ...r, post_meeting_rate: 0 })) },
  "future timestamp": { snapshot_at: "2026-12-18T02:00:00Z" },
  "stale snapshot": { snapshot_at: "2026-11-18T02:00:00Z" },
  "wrong bank": { bank_code: "ECB" },
  "demo snapshot": { estimation_basis: "mock (synthetic test data — not market-derived)" },
  "spot proxy": { estimation_basis: "spot-anchored — forward odds unavailable" },
  "empty distribution": { rows: fed.rows.map((r) => ({ ...r, probability: 0 })) },
  "invalid date": { rows: rowsFor("2026-12-32") },
  "unscheduled December 2026 meeting": { rows: rowsFor("2026-12-20") },
  "missing first decision": { rows: rowsFor("2027-03-17") },
  "future New York session": { source_date: "2026-12-18" },
  "invalid New York session": { source_date: "2026-11-31" },
  "stale New York session": { source_date: "2026-12-12" },
  "stale individual quote": { rows: fed.rows.map((r) => ({ ...r, source_date: "2026-12-12" })) },
  "synthetic row": { rows: fed.rows.map((r) => ({ ...r, estimation_basis: "mock" })) },
  "conflicting quote dates": { source_date: "2026-12-16", rows: fed.rows.map((r) => ({
    ...r, source_date: "2026-12-17",
  })) },
  "October strategy meeting": { rows: rowsFor("2027-10-27") },
  "superseded December date": { rows: rowsFor("2027-12-08") },
})) {
  test(name + " cannot be published", async (t) => {
    fixture(t, { ...fed, ...invalid });
    assert.equal((await getBank("fed")).data.length, 0);
    assert.equal((await status()).status, 503);
  });
}

test("Berlin calendar days remain stable across both daylight saving changes", () => {
  assert.equal(policy.berlinDate(new Date("2026-12-31T23:00:00Z")), "2027-01-01");
  assert.equal(policy.berlinDate(new Date("2026-06-30T22:00:00Z")), "2026-07-01");
  assert.equal(policy.daysUntilMeeting("2026-03-30", new Date("2026-03-28T23:00:00Z")), 1);
  assert.equal(policy.daysUntilMeeting("2026-10-26", new Date("2026-10-24T22:00:00Z")), 1);
  assert.equal(policy.daysUntilMeeting("2026-06-30", new Date("2026-06-30T22:00:00Z")), -1);
});

test("the ECB change stays explicitly dated on both sides of each policy boundary", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-22T22:59:59Z") });
  for (const instant of [
    "2026-12-22T22:59:59Z", "2026-12-22T23:00:00Z",
    "2027-02-04T13:14:59Z", "2027-02-04T13:15:00Z",
  ]) {
    t.mock.timers.setTime(Date.parse(instant));
    assert.equal(policy.ECB_DEPOSIT_CHANGE, "2.50% to 2.75%");
    const record = policy.ecbMeetingCopy("2026-12-17", "Dec 17");
    assert.equal(record.completed, true);
    assert.match(record.answer, /December 17, 2026.+2\.50% to 2\.75%, effective December 23, 2026/);
    assert.doesNotMatch(record.answer, /current|today|now/i);
  }
  assert.equal(policy.upcomingEcbDecisions()[0], "2027-03-18");
  assert.ok(policy.ecbMeetingCopy("2027-02-04", "Feb 4").completed);
});

test("the sitemap covers every dated decision without a price feed or duplicate aliases", async (t) => {
  fixture(t, null);
  const links = async () => (await sitemap()).map(({ url }) => new URL(url).pathname);
  const paths = await links();
  assert.equal(paths.length, new Set(paths).size);
  const meetings = paths.filter((p) => p.startsWith("/meeting/"));
  assert.equal(meetings.length, 25);
  for (const date of policy.upcomingFedDecisions()) assert.ok(meetings.includes("/meeting/FED-" + date));
  for (const date of policy.upcomingEcbDecisions()) assert.ok(meetings.includes("/meeting/ECB-" + date));
  assert.ok(meetings.includes("/meeting/FED-2026-12-09"));
  assert.ok(meetings.includes("/meeting/ECB-2026-12-17"));
  assert.ok(!meetings.includes("/meeting/FED-2026-10-28"));
  assert.ok(!meetings.includes("/meeting/FED-2027-10-27"));
  t.mock.timers.setTime(Date.parse("2027-02-04T13:14:59Z"));
  const before = await links();
  assert.ok(!before.includes("/meeting/FED-2027-01-27"));
  assert.ok(before.includes("/meeting/ECB-2027-02-04"));
  t.mock.timers.tick(1000);
  const after = await links();
  assert.ok(!after.includes("/meeting/ECB-2027-02-04"));
  assert.ok(after.includes("/meeting/ECB-2026-12-17"));
  assert.ok(after.includes("/meeting/FED-2026-12-09"));
  assert.equal(globalThis.fetch.mock.callCount(), 0);
});

test("the revised Fed calendar lists only seven decision days in 2027", () => {
  assert.deepEqual(policy.upcomingFedDecisions("2026-01-01").slice(0, 8), [
    "2026-01-28", "2026-03-18", "2026-04-29", "2026-06-17",
    "2026-07-29", "2026-09-16", "2026-10-28", "2026-12-09",
  ]);
  assert.deepEqual(policy.upcomingFedDecisions("2026-12-18"), [
    "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09",
    "2027-07-28", "2027-09-15", "2027-11-17",
  ]);
  assert.equal(policy.berlinDecisionTime("FED", "2027-01-27"), "20:00 Berlin time");
  assert.equal(policy.berlinDecisionTime("FED", "2027-03-17"), "19:00 Berlin time");
  assert.equal(policy.berlinDecisionTime("FED", "2027-06-09"), "20:00 Berlin time");
  assert.equal(policy.berlinDecisionTime("FED", "2027-11-01"), "19:00 Berlin time");
  assert.equal(policy.berlinDecisionTime("ECB", "2027-06-10"), "14:15 Berlin time");
});

for (const [first, second, release] of [
  ["2027-01-27", "2027-03-17", "2027-01-27T19:00:00Z"],
  ["2027-03-17", "2027-04-28", "2027-03-17T18:00:00Z"],
]) {
  test("the entire curve expires at the " + first + " announcement", async (t) => {
    const snapshot_at = new Date(Date.parse(release) - 60_000).toISOString();
    const file = { ...fed, source_date: first, snapshot_at, rows: [...rowsFor(first), ...rowsFor(second, 4.0625)] };
    fixture(t, file, new Date(Date.parse(release) - 2000).toISOString());
    assert.equal((await getBank("fed")).data.length, 2);
    assert.match((await status()).headers.get("cache-control"), /s-maxage=2,/);
    file.rows = rowsFor(second);
    assert.equal((await getBank("fed")).data.length, 0);
    assert.match((await status()).headers.get("cache-control"), /s-maxage=2,/);
    file.rows = [...rowsFor(first), ...rowsFor(second, 4.0625)];
    t.mock.timers.tick(2000);
    assert.equal((await getBank("fed")).data.length, 0);
    assert.equal(await getMeetingById("FED-" + second), null);
    file.rows = rowsFor(second);
    assert.equal((await status()).status, 503);
    file.snapshot_at = release;
    file.source_date = new Date(Date.parse(release) - 86_400_000).toISOString().slice(0, 10);
    assert.equal((await status()).status, 503);
    file.source_date = first;
    assert.equal((await status()).status, 503);
    t.mock.timers.tick(86_400_000);
    file.snapshot_at = new Date(Date.parse(release) + 86_400_000).toISOString();
    file.source_date = file.snapshot_at.slice(0, 10);
    assert.equal((await status()).status, 200);
    assert.equal((await getBank("fed")).data[0].meeting.meeting_date, second);
  });
}

test("show only the part of a run whose anchors reconstruct the expected path", async (t) => {
  const file = { ...fed, rows: [...fed.rows, ...rowsFor("2027-03-17", 3.125)] };
  fixture(t, file);
  assert.equal((await getBank("fed")).data.length, 1);
  file.rows = [...fed.rows, ...rowsFor("2027-03-17", 4.0626)];
  const { data } = await getBank("fed");
  assert.equal(data.length, 2);
  assert.equal(policy.forecastStartingRate(data[0]), 4.125);
  assert.equal(forecastExpiresAt(data), Date.parse(timestamp) + 4 * 86_400_000);
  assert.equal(forecastExpiresAt([]), 0);
});

test("a later release can change the beginning of the chart", async (t) => {
  fixture(t, { ...fed, snapshot_at: "2027-01-28T22:00:00Z", source_date: "2027-01-28",
    rows: rowsFor("2027-03-17", 4.375) }, "2027-01-28T23:00:00Z");
  const { data } = await getBank("fed");
  assert.equal(policy.publishedFedMidpoint(), null);
  assert.equal(policy.forecastStartingRate(data[0]), 4.375);
});

test("the published prefix stops at the first calendar gap", async (t) => {
  fixture(t, { ...fed, rows: [...fed.rows, ...rowsFor("2027-04-28")] });
  assert.deepEqual((await getBank("fed")).data.map((m) => m.meeting.meeting_date), [meetingDate]);
});

test("the published curve stops before an inconsistent source session", async (t) => {
  const rows = [
    ...fed.rows.map((r) => ({ ...r, source_date: "2026-12-17" })),
    ...rowsFor("2027-03-17").map((r) => ({ ...r, source_date: "2026-12-16" })),
  ];
  fixture(t, { ...fed, source_date: undefined, rows });
  assert.deepEqual((await getBank("fed")).data.map((m) => m.meeting.meeting_date), [meetingDate]);
});

test("a mismatched outcome label cannot appear in meeting copy", async (t) => {
  const rows = rowsFor(meetingDate);
  rows[2].outcome_label = "+50bp";
  fixture(t, { ...fed, rows });
  assert.equal((await getBank("fed")).data.length, 0);
});

for (const [source_date, snapshot_at, expires, date] of [
  ["2026-12-14", "2026-12-18T21:00:00Z", "2026-12-19T05:00:00Z", meetingDate],
  ["2027-03-10", "2027-03-12T21:00:00Z", "2027-03-15T04:00:00Z", "2027-03-17"],
  ["2027-11-03", "2027-11-05T21:00:00Z", "2027-11-08T05:00:00Z", "2027-11-17"],
]) {
  test("market session expires after four NY calendar days from " + source_date, async (t) => {
    fixture(t, { ...fed, source_date, snapshot_at, rows: rowsFor(date) },
      new Date(Date.parse(expires) - 2000).toISOString());
    assert.equal((await status()).status, 200);
    assert.match((await status()).headers.get("cache-control"), /s-maxage=2,/);
    t.mock.timers.tick(2000);
    assert.equal((await status()).status, 503);
  });
}

test("the release cutoff limits API, status, by-ID and shared caches", async (t) => {
  const date = "2027-03-17";
  fixture(t, { ...fed, source_date: date, snapshot_at: date + "T16:30:00Z", rows: rowsFor(date) },
    date + "T17:59:58Z");
  assert.equal(policy.upcomingFedDecisions()[0], date);
  const result = await probabilities(null, { params: Promise.resolve({ bank: "fed" }) });
  assert.equal((await result.json()).data.length, 1);
  assert.match(result.headers.get("cache-control"), /s-maxage=2,/);
  assert.match((await status()).headers.get("cache-control"), /s-maxage=2,/);
  t.mock.timers.tick(2000);
  assert.equal(policy.upcomingFedDecisions()[0], "2027-04-28");
  assert.equal((await getBank("fed")).data.length, 0);
  assert.equal(await getMeetingById("FED-" + date), null);
  assert.equal((await status()).status, 503);
});

test("ECB switches to the next date at 14:15 Berlin time", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-06-10T12:14:59Z") });
  assert.equal(policy.upcomingEcbDecisions()[0], "2027-06-10");
  t.mock.timers.tick(1000);
  assert.equal(policy.upcomingEcbDecisions()[0], "2027-07-22");
  assert.ok(policy.ecbMeetingCopy("2027-06-10", "June 10").completed);
});

test("the CDN lifetime cannot extend an aging forecast", async (t) => {
  fixture(t, fed, "2026-12-21T22:39:58Z");
  assert.match((await status()).headers.get("cache-control"), /s-maxage=2,/);
  t.mock.timers.tick(1500);
  assert.equal((await status()).headers.get("cache-control"), "no-store");
  t.mock.timers.tick(500);
  assert.equal((await status()).status, 503);
  assert.equal((await getBank("fed")).data.length, 0);
});

test("a configured database with incomplete rows cannot override the JSON or mask an outage", async (t) => {
  fixture(t, fed);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unit-test.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test";
  t.after(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  });
  const dbRows = fed.rows.map((r) => ({
    outcome_id: r.outcome_label, meeting_id: "meeting", label: r.outcome_label,
    delta_bps: r.outcome_delta_bps, probability: r.probability, snapshot_at: timestamp,
    source: "pipeline",
  }));
  const requested = [];
  globalThis.fetch.mock.mockImplementation(async (url) => {
    const path = new URL(url);
    requested.push(path);
    if (path.pathname.endsWith("/meetings")) {
      return Response.json([{ id: "meeting", meeting_date: row.meeting_date }]);
    }
    return Response.json(dbRows);
  });
  const body = await (await status()).json();
  assert.equal(body.supabase, "configured");
  assert.equal(body.data_source, "json_snapshots");
  assert.equal(requested[0].searchParams.get("central_banks.code"), "eq.FED");
  assert.equal(requested[0].searchParams.get("meeting_date"), "gte.2026-12-18");
  fs.readFile.mock.mockImplementation(async () => "null");
  assert.equal((await status()).status, 503);
  dbRows.forEach((r, i) => { r.post_meeting_rate = fed.rows[i].post_meeting_rate; });
  assert.equal((await status()).status, 503);
  dbRows.forEach((r) => { r.source_date = "2026-12-17"; });
  assert.equal((await getMeetingById("FED-" + meetingDate))?.meeting.id, "meeting");
  assert.equal((await (await status()).json()).data_source, "supabase");
  dbRows[0].source = "seed";
  assert.equal((await status()).status, 503);
  dbRows[0].source = "pipeline";
  dbRows[0].snapshot_at = null;
  assert.equal((await status()).status, 503);
  globalThis.fetch.mock.mockImplementation(async () => new Response(null, { status: 400 }));
  const failed = await (await status()).json();
  assert.equal(failed.ok, false);
  assert.equal(failed.supabase, "error");
});

test("database history rejects seed data and rows at or after the decision", async (t) => {
  fixture(t, null);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unit-test.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test";
  t.after(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  });
  const outcomes = rowsFor(pastMeeting).map((r) => ({
    id: r.outcome_label, label: r.outcome_label, delta_bps: r.outcome_delta_bps,
    meetings: { meeting_date: pastMeeting, central_banks: { code: "FED" } },
  }));
  const run = (snapshot_at, source = "pipeline") => historyRun(snapshot_at).map((r) => ({
    outcome_id: r.outcome_label, probability: r.probability, snapshot_at, source,
  }));
  let query;
  globalThis.fetch.mock.mockImplementation(async (url) => {
    const path = new URL(url);
    if (path.pathname.endsWith("/outcomes")) return Response.json(outcomes);
    query = path.searchParams;
    return Response.json([
      ...run(before), ...run(release), ...run(after), ...run("2026-12-08T11:00:00Z", "history-seed"),
      ...run("2026-12-08T12:00:00Z", "seed"), ...run("2026-12-08T13:00:00Z", "backfill"),
    ]);
  });
  const series = await getMeetingHistory("meeting");
  assert.equal(series.length, 5);
  assert.ok(query.getAll("snapshot_at").includes("lt.2026-12-09T19:00:00.000Z"));
  for (const outcome of series) {
    assert.deepEqual(outcome.series.map((p) => p.snapshot_at), ["2026-12-08T13:00:00Z", before]);
  }
});

test("the 2027 calendar download is complete, stable and subscription-free", async (t) => {
  const { GET } = await import("../src/app/fed-ecb-decisions-2027.ics/route.ts");
  const response = GET();
  assert.match(response.headers.get("Content-Type"), /^text\/calendar/);
  assert.match(response.headers.get("Content-Disposition"), /attachment;.*\.ics/);
  const ics = await response.text();
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.doesNotMatch(ics, /(?<!\r)\n|VALARM|ATTENDEE|ORGANIZER|RRULE|METHOD:REQUEST/);
  assert.ok(ics.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
  const events = [...ics.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)END:VEVENT/g)].map((m) => m[1]);
  assert.equal(events.length, 15);
  assert.equal(events.filter((e) => e.includes("UID:FED-")).length, 7);
  assert.equal(events.filter((e) => e.includes("UID:ECB-")).length, 8);
  assert.doesNotMatch(ics, /20271027|20271208|2028\d{4}T/);
  assert.ok(events[0].includes("DTSTART:20270127T190000Z"));
  assert.ok(events[1].includes("DTSTART:20270204T131500Z"));
  assert.ok(events[2].includes("DTSTART:20270317T180000Z"));
  assert.ok(events[2].includes("19:00 Berlin time"));
  assert.ok(events[5].includes("DTSTART:20270429T121500Z"));
  const seen = new Set();
  for (const event of events) {
    const id = event.match(/UID:((?:FED|ECB)-2027-\d\d-\d\d)@/)?.[1];
    assert.ok(id && !seen.has(id));
    seen.add(id);
    assert.ok(event.includes("URL:https://rateradar-web.vercel.app/meeting/" + id + "\r\n"));
    assert.ok(event.includes("TRANSP:TRANSPARENT\r\n"));
  }
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-07-07T01:03:00Z") });
  assert.equal(await GET().text(), ics);
  assert.ok(sitemap().some(({ url }) => url.endsWith("/2027-rate-decision-calendar")));
});
