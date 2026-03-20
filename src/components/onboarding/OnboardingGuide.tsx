import { useState } from "react";
import {
  Check,
  ChevronRight,
  ChevronLeft,
  SkipForward,
  Rocket,
  X,
  PartyPopper,
  MapPin,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useOnboarding, OnboardingStep } from "@/hooks/use-onboarding";
import { cn } from "@/lib/utils";
import { useDemo } from "@/contexts/DemoContext";

export function OnboardingGuide() {
  const { isDemo } = useDemo();
  const {
    steps,
    completedSteps,
    isVisible,
    currentStepIndex,
    currentStep,
    isOnCurrentStepPage,
    allComplete,
    markStepComplete,
    skipStep,
    dismissGuide,
    goToStep,
  } = useOnboarding();

  const [isCollapsed, setIsCollapsed] = useState(
    typeof window !== "undefined" && window.innerWidth < 640
  );

  if (!isVisible || isDemo) return null;

  const completedCount = completedSteps.length;
  const totalSteps = steps.length;
  const progressPercent = Math.round((completedCount / totalSteps) * 100);

  if (isCollapsed) {
    return (
      <div className="fixed bottom-4 right-4 z-50">
        <Button
          onClick={() => setIsCollapsed(false)}
          className="rounded-full shadow-lg h-12 px-4 gap-2"
        >
          <Rocket className="h-4 w-4" />
          <span className="text-sm font-medium">
            Setup {completedCount}/{totalSteps}
          </span>
        </Button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-72 sm:w-80 rounded-xl border bg-card shadow-2xl flex flex-col max-h-[60vh] sm:max-h-[calc(100vh-6rem)]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 p-4 pb-3 border-b">
        <div className="flex items-center gap-2 min-w-0">
          <Rocket className="h-4 w-4 text-primary shrink-0" />
          <h3 className="text-sm font-semibold truncate">Setup Guide</h3>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-xs text-muted-foreground">
            {completedCount}/{totalSteps}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-muted-foreground"
            onClick={() => setIsCollapsed(true)}
            title="Minimize"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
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

      {/* Progress */}
      <div className="px-4 pt-3 pb-2">
        <Progress value={progressPercent} className="h-1.5" />
      </div>

      {/* Current step guidance */}
      {currentStep && (
        <div className="px-4 pb-3">
          <div className="rounded-lg bg-primary/5 border border-primary/10 p-3">
            <div className="flex items-center gap-2 mb-1.5">
              <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="text-xs font-semibold text-primary">
                Step {currentStepIndex + 1}: {currentStep.title}
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {currentStep.guidance}
            </p>
            <div className="flex items-center gap-2 mt-3">
              {isOnCurrentStepPage ? (
                <Button
                  size="sm"
                  className="h-7 text-xs flex-1"
                  onClick={() => markStepComplete(currentStep.id)}
                >
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Mark as Done
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="h-7 text-xs flex-1"
                  onClick={() => goToStep(currentStep)}
                >
                  Go to this step
                  <ChevronRight className="h-3 w-3 ml-1" />
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => skipStep(currentStep.id)}
              >
                <SkipForward className="h-3 w-3 mr-1" />
                Skip
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Step list */}
      <ScrollArea className="flex-1 min-h-0">
        <div className="px-4 pb-4 space-y-0.5">
          {steps.map((step, i) => {
            const isCompleted = completedSteps.includes(step.id);
            const isCurrent = i === currentStepIndex;
            return (
              <button
                key={step.id}
                onClick={() => {
                  if (!isCompleted && !isCurrent) {
                    goToStep(step);
                  }
                }}
                className={cn(
                  "flex items-center gap-2.5 w-full rounded-md px-2 py-1.5 text-left transition-colors",
                  isCurrent && "bg-accent",
                  !isCompleted && !isCurrent && "hover:bg-accent/50 cursor-pointer",
                  isCompleted && "opacity-50"
                )}
              >
                <div
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                    isCompleted
                      ? "bg-primary text-primary-foreground"
                      : isCurrent
                      ? "border-2 border-primary text-primary"
                      : "border border-muted-foreground/30 text-muted-foreground"
                  )}
                >
                  {isCompleted ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    i + 1
                  )}
                </div>
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-xs font-medium leading-tight truncate",
                      isCompleted && "line-through text-muted-foreground",
                      isCurrent && "text-foreground"
                    )}
                  >
                    {step.title}
                  </p>
                  {!isCurrent && !isCompleted && (
                    <p className="text-[10px] text-muted-foreground truncate">
                      {step.description}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
