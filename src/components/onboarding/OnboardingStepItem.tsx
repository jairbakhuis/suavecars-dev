import { Check, ChevronRight, SkipForward } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { OnboardingStep } from "@/hooks/use-onboarding";

interface OnboardingStepItemProps {
  step: OnboardingStep;
  index: number;
  isCompleted: boolean;
  isCurrent: boolean;
  onGoTo: (step: OnboardingStep) => void;
  onSkip: (stepId: string) => void;
}

export function OnboardingStepItem({
  step,
  index,
  isCompleted,
  isCurrent,
  onGoTo,
  onSkip,
}: OnboardingStepItemProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2 transition-colors",
        isCurrent && "bg-accent/50",
        isCompleted && "opacity-60"
      )}
    >
      {/* Step number / check */}
      <div
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors",
          isCompleted
            ? "bg-primary text-primary-foreground"
            : isCurrent
            ? "border-2 border-primary text-primary"
            : "border border-muted-foreground/30 text-muted-foreground"
        )}
      >
        {isCompleted ? <Check className="h-3.5 w-3.5" /> : index + 1}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p
          className={cn(
            "text-sm font-medium leading-tight",
            isCompleted && "line-through text-muted-foreground"
          )}
        >
          {step.title}
        </p>
        {isCurrent && (
          <p className="text-xs text-muted-foreground mt-0.5">
            {step.description}
          </p>
        )}
      </div>

      {/* Actions */}
      {isCurrent && (
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            onClick={() => onSkip(step.id)}
          >
            <SkipForward className="h-3 w-3 mr-1" />
            Skip
          </Button>
          <Button
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => onGoTo(step)}
          >
            Go
            <ChevronRight className="h-3 w-3 ml-0.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
