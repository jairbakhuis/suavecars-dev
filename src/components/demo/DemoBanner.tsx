import { ExternalLink } from "lucide-react";

export function DemoBanner() {
  return (
    <div className="fixed top-0 left-0 right-0 z-[110] flex items-center justify-center gap-2 bg-primary px-4 py-2.5 text-primary-foreground shadow-md">
      <span className="text-sm font-medium">
        📋 You are exploring a live demo — no login required.
      </span>
      <span className="hidden sm:inline text-sm">Ready to manage your fleet professionally?</span>
      <a
        href="https://suavecarssaas.lovable.app"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-md bg-primary-foreground/20 px-3 py-1 text-sm font-semibold hover:bg-primary-foreground/30 transition-colors"
      >
        Start your free 14-day trial
        <ExternalLink className="h-3.5 w-3.5" />
      </a>
    </div>
  );
}
