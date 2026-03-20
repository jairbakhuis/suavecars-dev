import { Info } from "lucide-react";

export function DemoNotice() {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/50 p-4 text-sm text-muted-foreground">
      <Info className="h-4 w-4 mt-0.5 shrink-0" />
      <p>
        This is a demo environment with sample data reflecting a typical Caribbean car rental operation. All figures and client names are fictional.
      </p>
    </div>
  );
}
