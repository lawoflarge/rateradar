import {
  berlinDecisionTime, decisionTimeMs, upcomingEcbDecisions, upcomingFedDecisions,
} from "./policy-rates";

const dates = {
  FED: upcomingFedDecisions("2027-01-01"),
  ECB: upcomingEcbDecisions("2027-01-01"),
};

// Keep the one-time download stable as the live calendar rolls forward.
export const decisions2027 = (["FED", "ECB"] as const).flatMap((bank) =>
  dates[bank].filter((date) => date.startsWith("2027-")).map((date) => ({
    id: bank + "-" + date,
    bank,
    date,
    title: bank === "FED" ? "Fed rate decision" : "ECB rate decision",
    at: new Date(decisionTimeMs(bank, date)).toISOString(),
    berlin: berlinDecisionTime(bank, date),
  })),
).sort((a, b) => a.at.localeCompare(b.at));
