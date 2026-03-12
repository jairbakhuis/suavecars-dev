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

const levelColors: Record<RiskLevel, string> = {
  low: "bg-green-500",
  medium: "bg-orange-500",
  high: "bg-red-500",
};

const levelLabels: Record<RiskLevel, string> = {
  low: "Low Risk",
  medium: "Medium Risk",
  high: "High Risk",
};

const levelTextColors: Record<RiskLevel, string> = {
  low: "text-green-700 dark:text-green-400",
  medium: "text-orange-700 dark:text-orange-400",
  high: "text-red-700 dark:text-red-400",
};

const levelBgColors: Record<RiskLevel, string> = {
  low: "bg-green-50 border-green-200 dark:bg-green-950/30 dark:border-green-800",
  medium: "bg-orange-50 border-orange-200 dark:bg-orange-950/30 dark:border-orange-800",
  high: "bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-800",
};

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
              <span className={cn("inline-block h-2.5 w-2.5 rounded-full", levelColors[level])} />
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

        <AlertDialog open={showConfirm} onOpenChange={setShowConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("risk.dismissTitle", "Remove this risk flag?")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t(
                  "risk.dismissDescription",
                  "It won't come back unless new signals are detected."
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  onDismiss?.();
                  setShowConfirm(false);
                }}
              >
                {t("risk.confirmDismiss", "Remove Flag")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    );
  }

  // Inline dot badge for tables
  return (
    <>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex items-center gap-1 cursor-default">
              <span
                className={cn("inline-block h-2 w-2 rounded-full shrink-0", levelColors[level])}
              />
              {onDismiss && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowConfirm(true);
                  }}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                  title={t("risk.dismiss", "Dismiss risk flag")}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs">
            <p className="font-medium text-xs mb-1">{levelLabels[level]}</p>
            {reasons.map((reason, i) => (
              <p key={i} className="text-xs">
                {reason}
              </p>
            ))}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <AlertDialog open={showConfirm} onOpenChange={setShowConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("risk.dismissTitle", "Remove this risk flag?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "risk.dismissDescription",
                "It won't come back unless new signals are detected."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onDismiss?.();
                setShowConfirm(false);
              }}
            >
              {t("risk.confirmDismiss", "Remove Flag")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
