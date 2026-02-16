import { useState } from "react";
import { ChevronDown, ChevronUp, Rocket, X, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useOnboarding } from "@/hooks/use-onboarding";
import { OnboardingStepItem } from "./OnboardingStepItem";
import { cn } from "@/lib/utils";

export function OnboardingGuide() {
  const {
    steps,
    completedSteps,
    isVisible,
    currentStepIndex,
    markStepComplete,
    skipStep,
    dismissGuide,
    goToStep,
  } = useOnboarding();

  const [isExpanded, setIsExpanded] = useState(true);

  if (!isVisible) return null;

  const completedCount = completedSteps.length;
  const totalSteps = steps.length;
  const progressPercent = Math.round((completedCount / totalSteps) * 100);

  return (
    <div className="border-b bg-card">
      <div className="max-w-5xl mx-auto px-4 py-3">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-2 text-left flex-1 min-w-0"
          >
            <Rocket className="h-4 w-4 text-primary shrink-0" />
            <span className="text-sm font-semibold truncate">
              Setup Guide
            </span>
            <span className="text-xs text-muted-foreground shrink-0">
              {completedCount}/{totalSteps}
            </span>
            {isExpanded ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
            )}
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <Progress value={progressPercent} className="w-24 h-2" />
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-muted-foreground"
              onClick={dismissGuide}
              title="Dismiss guide"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Expanded steps */}
        {isExpanded && (
          <div className="mt-3 space-y-0.5 max-h-[400px] overflow-y-auto">
            {steps.map((step, i) => (
              <OnboardingStepItem
                key={step.id}
                step={step}
                index={i}
                isCompleted={completedSteps.includes(step.id)}
                isCurrent={i === currentStepIndex}
                onGoTo={(s) => {
                  goToStep(s);
                }}
                onSkip={skipStep}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
