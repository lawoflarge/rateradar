export const screenshots = {
  "01": "RateRadar showing the next Fed and ECB decisions and Berlin announcement times.",
  "02": "Meeting reminders and a Fed shift alert threshold of eight percentage points.",
  "03": "Published Fed target range and ECB deposit rate with their respective decision dates.",
  "04": "The Fed decision calendar showing the earlier Berlin announcement time in March.",
  "05": "The ECB deposit rate, effective date and calendar of upcoming decisions.",
  "06": "The in-app glossary explaining basis points, the FOMC and the federal funds target range.",
};

export function AppScreenshot({
  id,
  sizes,
  priority = false,
}: {
  id: keyof typeof screenshots;
  sizes: string;
  priority?: boolean;
}) {
  const src = `/shots/${id}`;
  return (
    <a
      className="block cursor-zoom-in rounded-lg shadow-lg outline-offset-4 focus-visible:outline-2"
      href={`${src}.webp`}
      aria-label={`Enlarge app screenshot. ${screenshots[id]}`}
    >
      {/* The full Apple artwork stays out of the thumbnail request. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${src}-560.webp`}
        srcSet={`${src}-560.webp 560w, ${src}-840.webp 840w`}
        sizes={sizes}
        width={1320}
        height={2868}
        alt={screenshots[id]}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        className="block h-auto w-full rounded-lg"
      />
    </a>
  );
}
