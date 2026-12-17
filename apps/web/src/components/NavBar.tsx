import Link from "next/link";
import { BrandMark } from "./BrandMark";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/fed", label: "Fed" },
  { href: "/ecb", label: "ECB" },
  { href: "/compare", label: "Fed vs ECB" },
  { href: "/scenarios", label: "Scenarios" },
  { href: "/methodology", label: "Methodology" },
  { href: "/glossary", label: "Glossary" },
  { href: "/brokers", label: "Brokers" },
  { href: "/about", label: "About" },
  { href: "/fed-rate-tracker-app", label: "iPhone app" },
];

export function NavBar() {
  return (
    <nav className="sticky top-0 z-30 border-b border-ink/15 bg-cream/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-col gap-1 px-5 pt-3 md:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:pt-0">
        <Link href="/" className="flex items-center gap-2">
          <BrandMark size="sm" />
          <span className="text-sm font-semibold tracking-tight text-ink">RateRadar</span>
        </Link>
        <div className="flex items-center gap-5 overflow-x-auto text-sm text-ink-soft">
          {LINKS.filter((l) => l.href !== "/").map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="shrink-0 whitespace-nowrap py-3.5 outline-offset-[-2px] transition-colors hover:text-hold hover:underline"
            >
              {l.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
