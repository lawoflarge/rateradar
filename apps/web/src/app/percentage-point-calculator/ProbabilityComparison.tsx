"use client";

import { useState } from "react";
import { comparePercentages, validPercentage } from "@/lib/percentage-points";

const signed = new Intl.NumberFormat("en-US", {
  signDisplay: "exceptZero",
  maximumFractionDigits: 1,
});

function Reading({
  name,
  value,
  set,
}: {
  name: string;
  value: string;
  set: (value: string) => void;
}) {
  const percent = value === "" ? NaN : Number(value);
  const invalid = !validPercentage(percent);
  return (
    <div>
      <label className="flex items-center justify-between gap-2">
        <span className="font-mono text-sm">{name}</span>
        <span className="flex items-center gap-1 font-mono text-xl">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            max="100"
            step="0.1"
            className="min-h-12 w-26 border-b border-cream/60 bg-transparent text-right tabular-nums focus-visible:outline-2 focus-visible:outline-cut-soft"
            value={value}
            aria-invalid={invalid}
            aria-describedby="reading-hint"
            onChange={(event) => set(event.target.value)}
          />
          %
        </span>
      </label>
      <input
        type="range"
        min="0"
        max="100"
        step="0.1"
        value={invalid ? 0 : percent}
        aria-label={`Adjust ${name.toLowerCase()} probability`}
        aria-valuetext={invalid ? "Choose a value" : `${percent}%`}
        onChange={(event) => set(event.target.value)}
        className="h-12 w-full cursor-pointer accent-cut-soft focus-visible:outline-2 focus-visible:outline-cut-soft"
      />
    </div>
  );
}

export default function ProbabilityComparison() {
  const [before, setBefore] = useState("40");
  const [after, setAfter] = useState("48");
  const result = before && after ? comparePercentages(Number(before), Number(after)) : null;

  return (
    <section aria-label="Compare two probabilities" className="bg-ink px-5 py-6 text-cream sm:px-9 sm:py-8">
      <div className="grid items-center gap-6 md:grid-cols-2 md:gap-12">
        <div>
          <p id="reading-hint" className="mb-2 text-sm text-cream/80">
            Enter 0 to 100 with up to one decimal place, or drag each marker.
          </p>
          <Reading name="Earlier" value={before} set={setBefore} />
          <Reading name="Later" value={after} set={setAfter} />
        </div>
        <output className="grid gap-4 border-t border-cream/30 pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-9" aria-live="polite" aria-atomic="true">
          {result ? (
            <>
              <span>
                <span className="block font-serif text-5xl leading-tight tabular-nums text-cut-soft">
                  {signed.format(result.points)}
                </span>
                {Math.abs(result.points) === 1 ? "percentage point" : "percentage points"}
              </span>
              <span>
                {result.relativePercent === null ? (
                  "Relative change is undefined when the earlier value is zero."
                ) : (
                  <>
                    <span className="block font-serif text-3xl tabular-nums">
                      {signed.format(result.relativePercent)}%
                    </span>
                    relative change
                  </>
                )}
              </span>
            </>
          ) : (
            "Enter both percentages from 0 to 100, with up to one decimal place."
          )}
        </output>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-cream/25 pt-4">
        <span className="mr-2 text-sm">Try an example</span>
        {[[40, 48], [60, 48], [0, 8]].map(([start, end]) => (
          <button
            key={start}
            type="button"
            onClick={() => { setBefore(String(start)); setAfter(String(end)); }}
            className="min-h-11 cursor-pointer border border-cream/40 px-3 font-mono text-sm hover:border-cut-soft hover:text-cut-soft focus-visible:outline-2 focus-visible:outline-cut-soft"
          >
            {start}% → {end}%
          </button>
        ))}
      </div>
    </section>
  );
}
