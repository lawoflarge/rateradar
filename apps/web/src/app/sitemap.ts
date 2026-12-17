import { screenshots } from "@/components/AppScreenshot";
import type { MetadataRoute } from "next";
import { getFedProbabilities } from "@/lib/data";
import { ECB_DECISION_ID, POLICY_REFERENCES } from "@/lib/policy-rates";
import { TERMS } from "@/lib/glossary-terms";

const BASE_URL = "https://rateradar-web.vercel.app";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/meeting/${ECB_DECISION_ID}`,
      lastModified: POLICY_REFERENCES.ECB.decisionISO,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    { url: `${BASE_URL}/`, lastModified: now, changeFrequency: "hourly", priority: 1 },
    { url: `${BASE_URL}/fed`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/ecb`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/compare`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    {
      url: `${BASE_URL}/methodology`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    { url: `${BASE_URL}/glossary`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/scenarios`, lastModified: now, changeFrequency: "hourly", priority: 0.7 },
    {
      url: `${BASE_URL}/percentage-point-calculator`,
      lastModified: "2026-12-17",
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/fed-rate-tracker-app`,
      images: Object.keys(screenshots).map((id) => `${BASE_URL}/shots/${id}.webp`),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/rate-cut-alerts`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/cme-fedwatch-alternative`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    { url: `${BASE_URL}/brokers`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
    { url: `${BASE_URL}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];

  const glossaryTerms: MetadataRoute.Sitemap = TERMS.map((t) => ({
    url: `${BASE_URL}/glossary/${t.slug}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));

  let meetings: MetadataRoute.Sitemap = [];
  try {
    const fed = await getFedProbabilities();
    meetings = fed.map((m) => ({
      url: `${BASE_URL}/meeting/${m.meeting.id}`,
      lastModified: new Date(m.snapshot_at),
      changeFrequency: "daily" as const,
      priority: 0.8,
    }));
  } catch {
    // Ignore; the sitemap is still valid without meeting pages
  }

  return [...staticPages, ...glossaryTerms, ...meetings];
}
