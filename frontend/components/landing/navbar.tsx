"use client";

import { Menu, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { navLinks } from "@/components/landing/landing-data";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button, buttonVariants } from "@/components/ui/button";
import { useBrowserAuthUser } from "@/lib/auth/browser";
import { cn } from "@/lib/utils";

function AuthNavLinks({
  mobile = false,
  onNavigate,
}: {
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const { user } = useBrowserAuthUser();

  if (user) {
    return (
      <>
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className={buttonVariants({
            variant: mobile ? "outline" : "ghost",
            size: mobile ? "default" : "sm",
          })}
        >
          Dashboard
        </Link>
        <Link
          href="/dashboard/projects/new"
          onClick={onNavigate}
          className={buttonVariants({ size: mobile ? "default" : "sm" })}
        >
          Start Research
        </Link>
      </>
    );
  }

  return (
    <>
      <Link
        href="/login"
        onClick={onNavigate}
        className={buttonVariants({
          variant: mobile ? "outline" : "ghost",
          size: mobile ? "default" : "sm",
        })}
      >
        Sign In
      </Link>
      <Link
        href="/signup"
        onClick={onNavigate}
        className={buttonVariants({ size: mobile ? "default" : "sm" })}
      >
        Start Research
      </Link>
    </>
  );
}

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2 font-semibold tracking-tight"
          aria-label="AI VentureLab home"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Sparkles className="size-4" aria-hidden="true" />
          </span>
          <span>AI VentureLab</span>
        </Link>

        <nav
          className="hidden items-center gap-6 lg:flex"
          aria-label="Primary navigation"
        >
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <ThemeToggle />
          <AuthNavLinks />
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle />
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </Button>
        </div>
      </div>

      <div
        id="mobile-navigation"
        className={cn(
          "border-t border-border/60 bg-background lg:hidden",
          mobileOpen ? "block" : "hidden"
        )}
      >
        <nav
          className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 sm:px-6"
          aria-label="Mobile navigation"
        >
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
          <div className="mt-3 grid gap-2 border-t border-border/60 pt-4">
            <AuthNavLinks mobile onNavigate={() => setMobileOpen(false)} />
          </div>
        </nav>
      </div>
    </header>
  );
}
