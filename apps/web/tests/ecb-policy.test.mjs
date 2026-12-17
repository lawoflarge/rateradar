import assert from "node:assert/strict";
import test from "node:test";
import {
  ECB_DECISION_ID,
  ECB_DECISION_TEXT,
  POLICY_REFERENCES,
  ecbMeetingCopy,
  upcomingEcbDecisions,
} from "../src/lib/policy-rates.ts";

test("the announced change and its effective date are distinct", () => {
  const decision = POLICY_REFERENCES.ECB;
  assert.equal(ECB_DECISION_ID, "ECB-2026-12-17");
  assert.equal(decision.url, "https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261217~97b834c192.en.html");
  assert.match(ECB_DECISION_TEXT, /December 17, 2026.*25-basis-point.*2\.50% to 2\.75%, effective December 23, 2026/);
  for (const today of ["2026-12-17", "2026-12-22", "2026-12-23", "2027-02-04"]) {
    const archived = ecbMeetingCopy("2026-12-17", "Dec 17, 2026", today);
    assert.equal(archived.completed, true);
    assert.equal(archived.answer, ECB_DECISION_TEXT);
    assert.equal(archived.source, decision.url);
    assert.doesNotMatch(archived.title + archived.answer, /expect|chance|hold|forecast|odds/i);
  }
});

test("the upcoming calendar contains only the ECB's monetary policy decision days", () => {
  // Day two entries in the official schedule retrieved on December 17, 2026.
  const dates = upcomingEcbDecisions("2026-12-17");
  assert.deepEqual(dates, [
    "2027-02-04", "2027-03-18", "2027-04-29", "2027-06-10",
    "2027-07-22", "2027-09-09", "2027-10-28", "2027-12-16",
    "2028-02-03", "2028-03-23", "2028-05-04", "2028-06-08",
    "2028-07-20", "2028-09-07", "2028-10-12", "2028-12-07",
  ]);
  assert.equal(upcomingEcbDecisions("2027-02-04")[0], "2027-02-04");
  assert.equal(upcomingEcbDecisions("2027-02-05")[0], "2027-03-18");
  assert.equal(upcomingEcbDecisions("2027-12-17")[0], "2028-02-03");
  assert.deepEqual(upcomingEcbDecisions("2028-12-08"), []);
});

test("other meetings do not inherit the December outcome or any placeholder odds", () => {
  const past = ecbMeetingCopy("2026-10-29", "Oct 29, 2026", "2026-12-17");
  const future = ecbMeetingCopy("2027-02-04", "Feb 4, 2027", "2026-12-17");
  assert.equal(past.completed, true);
  assert.equal(future.completed, false);
  assert.match(future.answer, /scheduled for Feb 4, 2027/);
  for (const copy of [past, future]) {
    assert.doesNotMatch(copy.title + copy.answer, /%|hold|December 17|December 23/i);
    assert.notEqual(copy.source, POLICY_REFERENCES.ECB.url);
  }
});
