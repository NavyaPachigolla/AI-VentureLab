"use client";

import { Bell, Menu, Search } from "lucide-react";

import { useDashboardUser } from "@/components/dashboard/dashboard-user-context";
import { LogoutButton } from "@/components/dashboard/logout-button";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type DashboardTopbarProps = {
  title: string;
  onMenuClick?: () => void;
  className?: string;
};

export function DashboardTopbar({
  title,
  onMenuClick,
  className,
}: DashboardTopbarProps) {
  const user = useDashboardUser();

  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/60 bg-background/80 px-4 backdrop-blur-xl sm:gap-4 sm:px-6",
        className
      )}
    >
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="lg:hidden"
        onClick={onMenuClick}
        aria-label="Open navigation menu"
      >
        <Menu className="size-4" />
      </Button>

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">
          {title}
        </h1>
      </div>

      <div className="hidden max-w-sm flex-1 md:block">
        <label className="relative block">
          <span className="sr-only">Search projects and reports</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            placeholder="Search projects, reports..."
            disabled
            aria-disabled="true"
            className="h-9 w-full rounded-lg border border-border/70 bg-muted/30 pr-3 pl-9 text-sm text-muted-foreground"
          />
        </label>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Notifications"
        >
          <Bell className="size-4" />
        </Button>
        <ThemeToggle />
        <div className="hidden min-w-0 sm:block">
          <p className="max-w-[10rem] truncate text-right text-xs font-medium">
            {user.displayName}
          </p>
          <p className="max-w-[10rem] truncate text-right text-[11px] text-muted-foreground">
            {user.email}
          </p>
        </div>
        <span
          className="flex size-8 items-center justify-center rounded-full border border-border/70 bg-muted/40 text-xs font-medium"
          aria-hidden="true"
        >
          {user.initials}
        </span>
        <LogoutButton className="hidden sm:inline-flex" />
      </div>
    </header>
  );
}
