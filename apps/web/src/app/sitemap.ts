import { screenshots } from "@/components/AppScreenshot";
import type { MetadataRoute } from "next";
import {
  ECB_DECISION_ID,
  FED_DECISION_ID,
  upcomingEcbDecisions,
  upcomingFedDecisions,
} from "@/lib/policy-rates";
import { TERMS } from "@/lib/glossary-terms";

const BASE_URL = "https://rateradar-web.vercel.app";

// A scheduled release can change the sitemap even without a new price file.
export const revalidate = 0;

export default function sitemap(): MetadataRoute.Sitemap {
  // Omit unknown modification dates instead of stamping every page on each crawl.
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, changeFrequency: "hourly", priority: 1 },
    { url: `${BASE_URL}/fed`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/ecb`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/compare`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${BASE_URL}/2027-rate-decision-calendar`, changeFrequency: "monthly", priority: 0.9 },
    {
      url: `${BASE_URL}/methodology`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    { url: `${BASE_URL}/glossary`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/scenarios`, changeFrequency: "hourly", priority: 0.7 },
    {
      url: `${BASE_URL}/percentage-point-calculator`,
      lastModified: "2026-12-17",
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/fed-rate-tracker-app`,
      images: Object.keys(screenshots).map((id) => `${BASE_URL}/shots/${id}.webp`),
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/rate-cut-alerts`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/cme-fedwatch-alternative`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    { url: `${BASE_URL}/brokers`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${BASE_URL}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  ];

  const glossaryTerms: MetadataRoute.Sitemap = TERMS.map((t) => ({
    url: `${BASE_URL}/glossary/${t.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));

  // List only future events and archived decisions with a published outcome.
  // A database UUID and its calendar alias must share one canonical URL.
  const ids = new Set([
    FED_DECISION_ID, ECB_DECISION_ID,
    ...upcomingFedDecisions().map((date) => `FED-${date}`),
    ...upcomingEcbDecisions().map((date) => `ECB-${date}`),
  ]);
  const meetings: MetadataRoute.Sitemap = [...ids].map((id) => ({
    url: `${BASE_URL}/meeting/${id}`,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  return [...staticPages, ...glossaryTerms, ...meetings];
}
