/** Only the Fed has a market-implied chart. ECB decisions have separate effective dates. */
export const CURRENT_POLICY_RATES = {
  FED: 4.125,
};

export const POLICY_REFERENCES = {
  FED: {
    date: "December 9, 2026",
    label: "Federal funds target range",
    rate: "4.00% to 4.25%",
    url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",
  },
  ECB: {
    date: "December 17, 2026",
    decisionISO: "2026-12-17",
    effectiveDate: "December 23, 2026",
    label: "ECB deposit facility rate",
    previousRate: "2.50%",
    rate: "2.75%",
    changeBps: 25,
    url: "https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261217~97b834c192.en.html",
  },
};

const decision = POLICY_REFERENCES.ECB;
export const ECB_DECISION_ID = `ECB-${decision.decisionISO}`;
export const ECB_DECISION_TEXT =
  `On ${decision.date}, the ECB announced a ${decision.changeBps}-basis-point increase in its deposit facility rate from ${decision.previousRate} to ${decision.rate}, effective ${decision.effectiveDate}.`;

export const ECB_CALENDAR_URL = "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html";

// Verified against the Governing Council calendar on December 17, 2026.
// Only day two of monetary policy meetings has a scheduled decision and press conference.
const ECB_DECISION_DATES = [
  "2027-02-04", "2027-03-18", "2027-04-29", "2027-06-10",
  "2027-07-22", "2027-09-09", "2027-10-28", "2027-12-16",
  "2028-02-03", "2028-03-23", "2028-05-04", "2028-06-08",
  "2028-07-20", "2028-09-07", "2028-10-12", "2028-12-07",
];

export function upcomingEcbDecisions(today = new Date().toISOString().slice(0, 10)) {
  return ECB_DECISION_DATES.filter((date) => date > decision.decisionISO && date >= today);
}

export function ecbMeetingCopy(iso: string, date: string, today = new Date().toISOString().slice(0, 10)) {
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
  const completed = iso < today || iso < decision.decisionISO;
  return {
    title: `ECB rate decision · ${date}`,
    question: completed ? "When was this ECB meeting?" : "When is this ECB decision?",
    answer: completed
      ? `The Governing Council met on ${date}. See the ECB’s archive for the published decision.`
      : `The ECB Governing Council has a rate decision scheduled for ${date}. RateRadar does not publish ECB probabilities.`,
    source: completed ? "https://www.ecb.europa.eu/press/govcdec/mopo/html/index.en.html" : ECB_CALENDAR_URL,
    sourceLabel: completed ? "ECB monetary policy decisions" : "Official ECB calendar",
    completed,
  };
}
