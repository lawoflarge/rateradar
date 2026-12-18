"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { DASHBOARD_TIME_ZONE } from "@/lib/policy-rates";

interface Props {
  children: ReactNode;
  expiresAt: number | null;
  sourceDate?: string;
  capturedAt?: string;
}

const berlinClock = new Intl.DateTimeFormat("en-US", {
  timeZone: DASHBOARD_TIME_ZONE, dateStyle: "medium", timeStyle: "short", hourCycle: "h23",
});

export function ForecastWindow({ children, expiresAt, sourceDate, capturedAt }: Props) {
  // A calendar without estimates needs no timer or refresh.
  if (expiresAt === null) return children;
  if (!sourceDate || !Number.isFinite(expiresAt) || expiresAt <= 0) return <Expired />;
  return (
    <UntilExpiry expiresAt={expiresAt}>
      <p className="my-4 text-sm leading-relaxed text-ink-mute">
        Quote session <time dateTime={sourceDate}>{sourceDate}</time>
        {capturedAt && (
          <> · Calculated <time dateTime={capturedAt}>{berlinClock.format(Date.parse(capturedAt))} Berlin</time></>
        )}
      </p>
      {children}
    </UntilExpiry>
  );
}

function UntilExpiry({ children, expiresAt }: { children: ReactNode; expiresAt: number }) {
  const router = useRouter();
  const refreshed = useRef<number | null>(null);
  const subscribe = useCallback((update: () => void) => {
    // Suspended tabs may skip the deadline timer or resume from the back/forward cache.
    let timer: number;
    function check() {
      const remaining = expiresAt - Date.now();
      if (remaining > 0) timer = window.setTimeout(check, remaining);
      else update();
    }
    check();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("pageshow", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("pageshow", update);
    };
  }, [expiresAt]);
  const status = useSyncExternalStore(
    subscribe,
    () => Date.now() < expiresAt ? "current" : document.hidden ? "hidden" : "expired",
    () => "current",
  );

  useEffect(() => {
    if (status !== "expired" || refreshed.current === expiresAt) return;
    refreshed.current = expiresAt;
    router.refresh();
  }, [status, expiresAt, router]);

  return status === "current" ? children : <Expired />;
}

function Expired() {
  return (
    <p role="status" className="my-8 leading-relaxed text-ink-soft">
      These estimates have expired.{" "}
      <a href="/fed" className="text-hold underline underline-offset-4">Check the Fed calendar.</a>
    </p>
  );
}
