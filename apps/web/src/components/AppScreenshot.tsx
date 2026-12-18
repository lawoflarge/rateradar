export const screenshots = {
  "01": "June 2026 RateRadar dashboard showing the June 17 Fed meeting.",
  "02": "Historical illustration of a forecast before the December 9, 2026 Fed decision showing a 64% chance of holding rates.",
  "03": "June 17, 2026 Fed meeting example with the probability table above a chart of past snapshots.",
  "04": "Meeting reminders and rate shift alerts with an eight percentage point threshold.",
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
        width={1290}
        height={2796}
        alt={screenshots[id]}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        className="block h-auto w-full rounded-lg"
      />
    </a>
  );
}
