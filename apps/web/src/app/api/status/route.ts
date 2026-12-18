import { NextResponse } from "next/server";
import { getFedForecast } from "@/lib/data";
import { forecastCacheControl } from "@/lib/snapshots";

/** Health describes the Fed forecasts a client can actually retrieve. */
export async function GET() {
  const { meetings, source, supabase, version } = await getFedForecast();
  const latest = meetings.reduce<string | null>((at, { snapshot_at }) =>
    !at || Date.parse(snapshot_at) > Date.parse(at) ? snapshot_at : at,
    null,
  );
  return NextResponse.json(
    {
      ok: latest !== null,
      supabase,
      data_source: source,
      snapshots: {
        fed: latest ? { at: latest, version } : null,
        ecb: null,
      },
      latest_snapshot_at: latest,
      version: "0.1.0",
    },
    {
      status: latest ? 200 : 503,
      headers: { "Cache-Control": forecastCacheControl(meetings, 60) },
    },
  );
}
