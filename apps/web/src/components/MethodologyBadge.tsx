import Link from "next/link";
import { DASHBOARD_TIME_ZONE } from "@/lib/policy-rates";

interface Props {
  version: string | null;
  snapshotAt: string;
}

export function MethodologyBadge({ version, snapshotAt }: Props) {
  return (
    <Link
      href="/methodology"
      className="inline-flex flex-wrap items-center gap-2 border border-ink/15 bg-cream-soft px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-mute transition-colors hover:border-cut/40 hover:text-ink"
      title="View the open methodology"
    >
      <span>Methodology{version && ` v${version}`}</span>
      <span aria-hidden className="text-ink-mute/50">·</span>
      <time dateTime={snapshotAt}>
        {new Date(snapshotAt).toLocaleString("en-US", {
          timeZone: DASHBOARD_TIME_ZONE, dateStyle: "medium", timeStyle: "short",
        })} Berlin
      </time>
    </Link>
  );
}
