"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Keyboard, Palette } from "lucide-react";
import { cn } from "@/lib/utils";

const TAB_BASE =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-2.5 text-[0.78rem] font-medium transition-colors sm:px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60";
const TAB_ACTIVE =
  "bg-ink text-[#f7f0e4] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1px_2px_rgba(43,33,25,0.25)]";
const TAB_IDLE = "text-ink-muted hover:bg-ink/[0.05] hover:text-ink";

/** Header tab control switching between Practice (/) and Builder (/builder). */
export function SiteTabs({ className }: { className?: string }) {
  const pathname = usePathname();
  const onBuilder = pathname?.startsWith("/builder") ?? false;

  return (
    <nav
      aria-label="Workspace"
      data-testid="site-tabs"
      className={cn(
        "flex shrink-0 items-center gap-0.5 rounded-full border border-line/70 bg-white/45 p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]",
        className,
      )}
    >
      <Link
        href="/"
        aria-current={!onBuilder ? "page" : undefined}
        aria-label="Practice typing"
        data-testid="nav-practice"
        className={cn(TAB_BASE, !onBuilder ? TAB_ACTIVE : TAB_IDLE)}
      >
        <Keyboard className="size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Practice</span>
      </Link>
      <Link
        href="/builder"
        aria-current={onBuilder ? "page" : undefined}
        aria-label="Keyboard Builder"
        data-testid="nav-builder"
        className={cn(TAB_BASE, onBuilder ? TAB_ACTIVE : TAB_IDLE)}
      >
        <Palette className="size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Builder</span>
      </Link>
    </nav>
  );
}
