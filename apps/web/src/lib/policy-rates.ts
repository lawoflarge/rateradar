import type { MeetingProbabilities } from "./types";

/** Only the Fed has a market-implied chart. ECB decisions have separate effective dates. */
export const CURRENT_POLICY_RATES = {
  FED: 4.125,
};

/** The chart must start at the Hold rate in the validated run. */
export function forecastStartingRate(first: MeetingProbabilities): number {
  const hold = first.outcomes.find(({ delta_bps }) => delta_bps === 0);
  if (!hold) throw new Error("Missing Hold outcome");
  return hold.post_meeting_rate;
}

/** Verified December 9 decision, effective until the next announcement. */
export function publishedFedMidpoint(now = Date.now()) {
  return newYorkDate(now) >= "2026-12-10" && fedDecisionWindow(now).last?.date === "2026-12-09"
    ? CURRENT_POLICY_RATES.FED : null;
}

export const DASHBOARD_TIME_ZONE = "Europe/Berlin";
const calendarDay = new Intl.DateTimeFormat("sv-SE", { timeZone: DASHBOARD_TIME_ZONE });
const marketDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" });

const releaseClocks = {
  FED: new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }),
  ECB: new Intl.DateTimeFormat("en-US", {
    timeZone: DASHBOARD_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }),
};

/** Fed releases at 14:00 in New York and ECB at 14:15 in Frankfurt.
 * The local offset at noon UTC applies throughout the announcement afternoon. */
export function decisionTimeMs(bank: "FED" | "ECB", date: string): number {
  const noon = Date.parse(date + "T12:00:00Z");
  const [hour, minute] = releaseClocks[bank].format(noon).split(":").map(Number);
  const scheduledMinute = bank === "FED" ? 0 : 15;
  return noon + ((14 - hour) * 60 + scheduledMinute - minute) * 60_000;
}

export function berlinDecisionTime(bank: "FED" | "ECB", date: string) {
  return releaseClocks.ECB.format(decisionTimeMs(bank, date)) + " Berlin time";
}

/** ISO calendar day in Berlin. Source timestamps and meeting dates remain unchanged. */
export function berlinDate(instant = new Date()): string {
  return calendarDay.format(instant);
}

export function newYorkDate(instantMs: number): string {
  return marketDay.format(instantMs);
}

/** At 05:00 UTC New York is at midnight or 01:00, before either DST switch. */
export function newYorkMidnight(day: string): number {
  const atFive = Date.parse(day + "T05:00:00Z");
  const hour = Number(releaseClocks.FED.format(atFive).slice(0, 2));
  return atFive - hour * 3_600_000;
}

export function daysUntilMeeting(meetingDate: string, now = new Date()): number {
  // Subtract date labels, not elapsed hours across 23- or 25-hour days.
  return (Date.parse(meetingDate) - Date.parse(berlinDate(now))) / 86_400_000;
}

export const POLICY_REFERENCES = {
  FED: {
    date: "December 9, 2026",
    decisionISO: "2026-12-09",
    midpoint: CURRENT_POLICY_RATES.FED,
    label: "Federal funds target range",
    rate: "4.00% to 4.25%",
    url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",
  },
  ECB: {
    date: "December 17, 2026",
    decisionISO: "2026-12-17",
    effectiveISO: "2026-12-23",
    effectiveDate: "December 23, 2026",
    label: "ECB deposit facility rate",
    previousRate: "2.50%",
    rate: "2.75%",
    changeBps: 25,
    url: "https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261217~97b834c192.en.html",
  },
};

const decision = POLICY_REFERENCES.ECB;
// Keep both rates and the effective date together so open tabs cannot imply a live rate.
export const ECB_DEPOSIT_CHANGE = `${decision.previousRate} to ${decision.rate}`;

export const FED_DECISION_ID = `FED-${POLICY_REFERENCES.FED.decisionISO}`;
export const ECB_DECISION_ID = `ECB-${decision.decisionISO}`;
export const ECB_DECISION_TEXT =
  `On ${decision.date}, the ECB announced a ${decision.changeBps}-basis-point increase in its deposit facility rate from ${ECB_DEPOSIT_CHANGE}, effective ${decision.effectiveDate}.`;

export const ECB_CALENDAR_URL = "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html";

export const FED_CALENDAR_URL = "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm";
// Federal Reserve FOMC calendar and its revised November 12, 2026 schedule.
// The October 2027 strategy discussion has no policy announcement.
const FED_DECISION_DATES = [
  "2026-01-28", "2026-03-18", "2026-04-29", "2026-06-17",
  "2026-07-29", "2026-09-16", "2026-10-28", "2026-12-09",
  "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09",
  "2027-07-28", "2027-09-15", "2027-11-17",
];
const FED_RELEASES = FED_DECISION_DATES.map((date) => ({ date, at: decisionTimeMs("FED", date) }));

export function fedDecisionWindow(now = Date.now()) {
  const index = FED_RELEASES.findLastIndex(({ at }) => at <= now);
  return { last: FED_RELEASES[index], next: FED_RELEASES[index + 1] };
}

export function upcomingFedDecisions(today?: string) {
  const now = Date.now();
  return FED_RELEASES.filter(({ date, at }) => today ? date >= today : at > now)
    .map(({ date }) => date);
}

// Verified against the Governing Council calendar on December 17, 2026.
// Only day two of monetary policy meetings has a scheduled decision and press conference.
const ECB_DECISION_DATES = [
  "2027-02-04", "2027-03-18", "2027-04-29", "2027-06-10",
  "2027-07-22", "2027-09-09", "2027-10-28", "2027-12-16",
  "2028-02-03", "2028-03-23", "2028-05-04", "2028-06-08",
  "2028-07-20", "2028-09-07", "2028-10-12", "2028-12-07",
];

export function isEcbDecision(iso: string) {
  return iso === decision.decisionISO || ECB_DECISION_DATES.includes(iso);
}

export function upcomingEcbDecisions(today?: string) {
  return ECB_DECISION_DATES.filter((date) =>
    date > decision.decisionISO && (today ? date >= today : decisionTimeMs("ECB", date) > Date.now()),
  );
}

export function ecbMeetingCopy(iso: string, date: string, today?: string) {
  if (iso === decision.decisionISO) {
    return {
      title: `ECB raises deposit rate to ${decision.rate} effective ${decision.effectiveDate}`,
      question: `What did the ECB decide on ${decision.date}?`,
      answer: ECB_DECISION_TEXT,
      source: decision.url,
      sourceLabel: "Read the ECB decision",
      completed: true,
    };
  }
  const completed = iso < decision.decisionISO ||
    (today ? iso < today : decisionTimeMs("ECB", iso) <= Date.now());
  return {
    title: `ECB rate decision · ${date}`,
    question: completed ? "When was this ECB meeting?" : "When is this ECB decision?",
    answer: completed
      ? `The scheduled release time for ${date} has passed. Check the ECB’s archive for the decision.`
      : `The ECB Governing Council has a rate decision scheduled for ${date} at ${berlinDecisionTime("ECB", iso)}. RateRadar does not publish ECB probabilities.`,
    source: completed ? "https://www.ecb.europa.eu/press/govcdec/mopo/html/index.en.html" : ECB_CALENDAR_URL,
    sourceLabel: completed ? "ECB monetary policy decisions" : "Official ECB calendar",
    completed,
  };
}
