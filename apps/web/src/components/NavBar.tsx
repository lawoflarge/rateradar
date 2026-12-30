"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "./BrandMark";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/fed", label: "Fed" },
  { href: "/ecb", label: "ECB" },
  { href: "/compare", label: "Fed vs ECB" },
  { href: "/2027-rate-decision-calendar", label: "2027 calendar" },
  { href: "/scenarios", label: "Scenarios" },
  { href: "/methodology", label: "Methodology" },
  { href: "/glossary", label: "Glossary" },
  { href: "/brokers", label: "Brokers" },
  { href: "/about", label: "About" },
  { href: "/fed-rate-tracker-app", label: "iPhone app" },
];

export function NavBar() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="@container sticky top-0 z-30 border-b border-ink/15 bg-cream/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link aria-label="RateRadar home" href="/" className="flex min-h-12 min-w-11 items-center gap-2">
          <BrandMark size="sm" />
          <span className="hidden text-sm font-semibold tracking-tight text-ink @min-[14rem]:inline">RateRadar</span>
        </Link>
        <div className="hidden items-center gap-5 text-sm text-ink-soft @min-[64rem]:flex">
          {LINKS.filter((link) => link.href !== "/").map((link) => (
            <Link key={link.href} href={link.href}
              className="whitespace-nowrap py-3.5 outline-offset-[-2px] hover:text-hold hover:underline">
              {link.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-4 text-sm @min-[64rem]:hidden">
          <Link className="hidden py-3 font-medium text-hold underline underline-offset-4 @min-[20rem]:block" href="/2027-rate-decision-calendar">
            Calendar
          </Link>
          <details
            key={pathname}
            className="group"
            onKeyDown={(event) => {
              if (event.key !== "Escape" || !event.currentTarget.open) return;
              event.currentTarget.open = false;
              event.currentTarget.querySelector("summary")?.focus();
            }}
          >
            <summary className="flex min-h-12 min-w-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
              Menu
              <span aria-hidden="true" className="text-lg group-open:rotate-45">+</span>
            </summary>
            <div className="absolute inset-x-0 top-full max-h-[75dvh] overflow-y-auto border-y border-ink/15 bg-cream shadow-lg">
              <div className="mx-auto grid max-w-xl grid-cols-1 gap-x-4 px-5 py-3 [overflow-wrap:anywhere] @min-[22rem]:grid-cols-2">
                {LINKS.map((link) => (
                  <a key={link.href} href={link.href} className="flex min-h-12 items-center border-b border-ink/10 py-2 hover:underline">
                    {link.label}
                  </a>
                ))}
              </div>
            </div>
          </details>
        </div>
      </div>
    </nav>
  );
}
