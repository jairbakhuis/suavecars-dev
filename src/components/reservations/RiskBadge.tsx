import { useState } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import type { RiskLevel } from "@/hooks/use-risk-score";

interface RiskBadgeProps {
  level: RiskLevel;
  reasons: string[];
  reservationId: string;
  onDismiss?: () => void;
  /** Show as prominent badge with reasons listed (for detail page) */
  prominent?: boolean;
}

const levelPillStyles: Record<RiskLevel, string> = {
  low: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300",
  medium: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
  high: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
};

const levelLabels: Record<RiskLevel, string> = {
  low: "Low Risk",
  medium: "Medium Risk",
  high: "High Risk",
};

const levelTextColors: Record<RiskLevel, string> = {
  low: "text-yellow-700 dark:text-yellow-400",
  medium: "text-orange-700 dark:text-orange-400",
  high: "text-red-700 dark:text-red-400",
};

const levelBgColors: Record<RiskLevel, string> = {
  low: "bg-yellow-50 border-yellow-200 dark:bg-yellow-950/30 dark:border-yellow-800",
  medium: "bg-orange-50 border-orange-200 dark:bg-orange-950/30 dark:border-orange-800",
  high: "bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-800",
};

const levelDismissHover: Record<RiskLevel, string> = {
  low: "hover:bg-yellow-200/60 dark:hover:bg-yellow-800/40",
  medium: "hover:bg-orange-200/60 dark:hover:bg-orange-800/40",
  high: "hover:bg-red-200/60 dark:hover:bg-red-800/40",
};

function DismissDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("risk.dismissTitle", "Remove this risk flag?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("risk.dismissDescription", "It won't come back unless new signals are detected.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            {t("risk.confirmDismiss", "Remove Flag")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function RiskBadge({
  level,
  reasons,
  reservationId,
  onDismiss,
  prominent = false,
}: RiskBadgeProps) {
  const { t } = useTranslation();
  const [showConfirm, setShowConfirm] = useState(false);

  if (prominent) {
    return (
      <>
        <div className={cn("rounded-lg border p-3 space-y-2", levelBgColors[level])}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={cn("text-sm font-semibold", levelTextColors[level])}>
                {levelLabels[level]}
              </span>
            </div>
            {onDismiss && (
              <button
                onClick={() => setShowConfirm(true)}
                className="text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded"
                title={t("risk.dismiss", "Dismiss risk flag")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <ul className="space-y-1">
            {reasons.map((reason, i) => (
              <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                <span className="mt-1 shrink-0">•</span>
                {reason}
              </li>
            ))}
          </ul>
        </div>
        <DismissDialog
          open={showConfirm}
          onOpenChange={setShowConfirm}
          onConfirm={() => { onDismiss?.(); setShowConfirm(false); }}
        />
      </>
    );
  }

  // Pill badge for tables — matches StatusBadge style
  return (
    <>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap cursor-default",
                levelPillStyles[level]
              )}
            >
              {levelLabels[level]}
              {onDismiss && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowConfirm(true);
                  }}
                  className={cn(
                    "rounded-full p-0.5 -mr-0.5 transition-colors",
                    levelDismissHover[level]
                  )}
                  title={t("risk.dismiss", "Dismiss risk flag")}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs">
            {reasons.map((reason, i) => (
              <p key={i} className="text-xs">
                {reason}
              </p>
            ))}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <DismissDialog
        open={showConfirm}
        onOpenChange={setShowConfirm}
        onConfirm={() => { onDismiss?.(); setShowConfirm(false); }}
      />
    </>
  );
}
