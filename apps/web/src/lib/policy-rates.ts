/** Dated policy references used to anchor the web charts. */

import type { BankCode } from "./types";

export const CURRENT_POLICY_RATES: Record<BankCode, number> = {
  FED: 4.125,
  ECB: 2.5,
};

export const POLICY_REFERENCES = {
  FED: {
    date: "December 9, 2026",
    label: "Federal funds target range",
    rate: "4.00% to 4.25%",
    url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",
  },
  ECB: {
    date: "October 29, 2026",
    label: "ECB deposit facility rate",
    rate: `${CURRENT_POLICY_RATES.ECB.toFixed(2)}%`,
    url: "https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.mp261029~9a493adf17.en.html",
  },
};
