import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

interface WizardStepsProps {
  currentStep: number;
  steps: Array<{
    label: string;
    description?: string;
  }>;
}

export function WizardSteps({ currentStep, steps }: WizardStepsProps) {
  return (
    <nav aria-label="Progress" className="mb-8">
      <ol className="flex items-center justify-between">
        {steps.map((step, index) => {
          const stepNumber = index + 1;
          const isCompleted = stepNumber < currentStep;
          const isCurrent = stepNumber === currentStep;

          return (
            <li key={step.label} className="relative flex-1">
              <div className="flex items-center">
                {/* Connector line (left) */}
                {index > 0 && (
                  <div
                    className={cn(
                      "absolute left-0 top-1/2 -translate-y-1/2 h-0.5 w-full -translate-x-1/2",
                      isCompleted || isCurrent ? "bg-primary" : "bg-muted"
                    )}
                    style={{ width: "calc(100% - 40px)", left: "-50%" }}
                  />
                )}
                
                {/* Step circle */}
                <div
                  className={cn(
                    "relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors mx-auto",
                    isCompleted
                      ? "border-primary bg-primary text-primary-foreground"
                      : isCurrent
                      ? "border-primary bg-background text-primary"
                      : "border-muted bg-background text-muted-foreground"
                  )}
                >
                  {isCompleted ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    stepNumber
                  )}
                </div>
              </div>
              
              {/* Label */}
              <div className="mt-2 text-center">
                <span
                  className={cn(
                    "text-sm font-medium",
                    isCurrent ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  {step.label}
                </span>
                {step.description && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {step.description}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
