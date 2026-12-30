import { Sparkles } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function QuickStart() {
  return (
    <Card className="mb-8 border-border/70 bg-gradient-to-br from-primary/10 via-background to-sky-500/10">
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Sparkles className="size-4" aria-hidden="true" />
            </span>
            <CardTitle className="text-xl">
              Have a new startup or project idea?
            </CardTitle>
          </div>
          <CardDescription className="max-w-2xl text-base">
            Save a structured project brief so your idea, problem, target users,
            and research goals are ready for validation.
          </CardDescription>
        </div>
        <Link
          href="/dashboard/projects/new"
          className={cn(buttonVariants(), "shrink-0")}
        >
          Start New Analysis
        </Link>
      </CardHeader>
      <CardContent className="pt-0">
        <p className="text-xs text-muted-foreground">
          Project briefs are saved to your account in Supabase. Automated
          multi-agent research connects in a future phase.
        </p>
      </CardContent>
    </Card>
  );
}
