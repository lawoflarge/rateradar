import { decisions2027 } from "@/lib/decision-calendar";

export const dynamic = "force-static";

/** RFC 5545. Absolute instants preserve both clocks during the US–EU DST gap. */
export function GET() {
  const events = decisions2027.flatMap(({ id, title, at, berlin }) => [
    "BEGIN:VEVENT",
    "UID:" + id + "@rateradar-web.vercel.app",
    "DTSTAMP:20261218T020000Z",
    "DTSTART:" + at.replace(/[-:]/g, "").replace(".000Z", "Z"),
    "SUMMARY:" + title,
    "DESCRIPTION:" + berlin + ". Tentative date. Check for changes.",
    "URL:https://rateradar-web.vercel.app/meeting/" + id,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ]);
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RateRadar//Fed and ECB decision calendar 2027//EN",
    ...events,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="fed-ecb-decisions-2027.ics"',
    },
  });
}
