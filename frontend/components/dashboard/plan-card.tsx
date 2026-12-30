import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function PlanCard() {
  return (
    <Card className="border-border/70 bg-muted/20">
      <CardHeader>
        <CardTitle className="text-base">AI VentureLab Workspace</CardTitle>
        <CardDescription>
          Free preview — billing and subscriptions are not configured yet.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">
          All authenticated users can create, view, edit, and delete their own
          project briefs.
        </p>
      </CardContent>
    </Card>
  );
}
