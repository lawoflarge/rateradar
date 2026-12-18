"use client";

import { useSyncExternalStore } from "react";
import { berlinDecisionTime, daysUntilMeeting, decisionTimeMs } from "@/lib/policy-rates";
import type { BankCode } from "@/lib/types";

interface Props {
  meetingDate: string; // ISO date (YYYY-MM-DD)
  bank?: BankCode;
}

function subscribe(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(timer);
}

export function MeetingCountdown({ meetingDate, bank = "FED" }: Props) {
  const cutoff = decisionTimeMs(bank, meetingDate);
  const days = useSyncExternalStore(
    subscribe,
    () => Date.now() >= cutoff ? -1 : daysUntilMeeting(meetingDate),
    () => null,
  );
  if (days !== null && days < 0) return <span>Scheduled release time has passed</span>;
  return (
    <span>
      {days === 0 && "Today · "}
      {days === 1 && "Tomorrow · "}
      {days !== null && days > 1 && (
        <>In <span className="font-mono tabular-nums">{days}</span> days · </>
      )}
      {berlinDecisionTime(bank, meetingDate)}
    </span>
  );
}
