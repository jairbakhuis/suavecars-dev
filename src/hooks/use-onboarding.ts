import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useTenant } from "@/contexts/TenantContext";
import { useAdminBasePath } from "@/hooks/use-base-path";

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  guidance: string; // shown when the user is on the target page
  navigateTo: string;
  type: "settings" | "page";
  tabId?: string;
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: "general", title: "General Settings",
    description: "Set up your business identity",
    guidance: "Configure your business name, default currency, tax percentage, and upload your company logo. These details appear on invoices, contracts, and your public website.",
    navigateTo: "/settings?tab=general", type: "settings", tabId: "general",
  },
  {
    id: "website", title: "Website",
    description: "Customize your public site",
    guidance: "Set up your public-facing website appearance. Add a hero image, tagline, and configure the look and feel that your customers will see when they visit your booking page.",
    navigateTo: "/settings?tab=website", type: "settings", tabId: "website",
  },
  {
    id: "maintenance", title: "Maintenance",
    description: "Define maintenance intervals",
    guidance: "Configure maintenance intervals for your fleet. Set kilometer thresholds and time intervals so you get timely reminders when vehicles are due for servicing.",
    navigateTo: "/settings?tab=maintenance", type: "settings", tabId: "maintenance",
  },
  {
    id: "contract", title: "Contract Template",
    description: "Set up your rental contract",
    guidance: "Customize your rental contract template. Define the terms and conditions, cancellation policy, and any legal clauses that will appear on every rental agreement.",
    navigateTo: "/settings?tab=contract", type: "settings", tabId: "contract",
  },
  {
    id: "locations", title: "Locations",
    description: "Add pickup & return locations",
    guidance: "Add your pickup and return locations. Include the address, contact details, and operating hours. You can also set location-specific pickup and drop-off fees.",
    navigateTo: "/settings?tab=locations", type: "settings", tabId: "locations",
  },
  {
    id: "extras", title: "Extras",
    description: "Configure rental add-ons",
    guidance: "Set up optional extras that customers can add to their booking — things like GPS, child seats, additional insurance, or WiFi hotspots. Set daily rates or flat fees for each.",
    navigateTo: "/settings?tab=extras", type: "settings", tabId: "extras",
  },
  {
    id: "categories", title: "Categories",
    description: "Create vehicle categories",
    guidance: "Organize your fleet into categories like Economy, SUV, Luxury, or Van. Categories help customers filter vehicles on your booking page and keep your fleet organized.",
    navigateTo: "/settings?tab=categories", type: "settings", tabId: "categories",
  },
  {
    id: "options", title: "Config Options",
    description: "Define fuel types & transmissions",
    guidance: "Set up the configuration options available for your vehicles — fuel types (petrol, diesel, electric), transmission types (automatic, manual), and any other vehicle attributes.",
    navigateTo: "/settings?tab=options", type: "settings", tabId: "options",
  },
  {
    id: "seasons", title: "Seasons",
    description: "Set seasonal pricing",
    guidance: "Define high and low seasons with date ranges and price multipliers. During peak season you can automatically charge higher rates, and offer discounts in quiet periods.",
    navigateTo: "/settings?tab=seasons", type: "settings", tabId: "seasons",
  },
  {
    id: "communication", title: "Communication",
    description: "Set up client reminders",
    guidance: "Configure automated email reminders that are sent to clients before pickup or dropoff. Set the timing, customize the email template with placeholders, and keep your customers informed automatically.",
    navigateTo: "/settings?tab=communication", type: "settings", tabId: "communication",
  },
  {
    id: "add-car-model", title: "Add Car Model",
    description: "Create your first car model",
    guidance: "Head to your Fleet page and click 'Add Car Model' to create your first vehicle model. Set the brand, model name, daily rate, deposit amount, and upload a photo.",
    navigateTo: "/fleet", type: "page",
  },
  {
    id: "add-vehicle", title: "Add Vehicle",
    description: "Register your first vehicle",
    guidance: "Now add a physical vehicle to your fleet. Click 'Add Vehicle', select the car model you just created, enter the license plate, color, mileage, and VIN number.",
    navigateTo: "/fleet", type: "page",
  },
  {
    id: "first-reservation", title: "First Reservation",
    description: "Create your first booking",
    guidance: "You're almost done! Go to Reservations and click 'New Reservation' to create your first booking. Select a vehicle, set the dates, and add customer details.",
    navigateTo: "/reservations", type: "page",
  },
];

export function useOnboarding() {
  const { user } = useAuth();
  const { tenantId, tenantSlug } = useTenant();
  const navigate = useNavigate();
  const location = useLocation();
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [dismissed, setDismissed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [rowId, setRowId] = useState<string | null>(null);

  const basePath = useAdminBasePath();

  useEffect(() => {
    if (!user?.id || !tenantId) {
      setIsLoading(false);
      return;
    }
    fetchOnboarding();
  }, [user?.id, tenantId]);

  const fetchOnboarding = async () => {
    if (!user?.id || !tenantId) return;
    setIsLoading(true);

    const { data, error } = await supabase
      .from("onboarding_progress" as any)
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Error fetching onboarding:", error);
      setIsLoading(false);
      return;
    }

    if (data) {
      const row = data as any;
      setCompletedSteps(row.completed_steps || []);
      setDismissed(row.dismissed || false);
      setRowId(row.id);
    } else {
      const autoCompleted = await detectCompletedSteps();
      const { data: newRow, error: insertError } = await supabase
        .from("onboarding_progress" as any)
        .insert({ tenant_id: tenantId, user_id: user.id, completed_steps: autoCompleted, dismissed: false } as any)
        .select()
        .single();

      if (!insertError && newRow) {
        const row = newRow as any;
        setCompletedSteps(row.completed_steps || []);
        setDismissed(false);
        setRowId(row.id);
      }
    }
    setIsLoading(false);
  };

  const detectCompletedSteps = async (): Promise<string[]> => {
    if (!tenantId) return [];
    const detected: string[] = [];
    const { count: modelCount } = await supabase.from("car_models").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId);
    if (modelCount && modelCount > 0) detected.push("add-car-model");
    const { count: vehicleCount } = await supabase.from("vehicles").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId);
    if (vehicleCount && vehicleCount > 0) detected.push("add-vehicle");
    const { count: resCount } = await supabase.from("reservations").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId);
    if (resCount && resCount > 0) detected.push("first-reservation");
    return detected;
  };

  const updateProgress = useCallback(async (steps: string[], isDismissed?: boolean) => {
    if (!rowId) return;
    const update: Record<string, string[] | boolean> = { completed_steps: steps };
    if (isDismissed !== undefined) update.dismissed = isDismissed;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await supabase.from("onboarding_progress").update(update as any).eq("id", rowId);
  }, [rowId]);

  const markStepComplete = useCallback(async (stepId: string) => {
    if (completedSteps.includes(stepId)) return;
    const newSteps = [...completedSteps, stepId];
    setCompletedSteps(newSteps);
    await updateProgress(newSteps);
  }, [completedSteps, updateProgress]);

  const skipStep = useCallback(async (stepId: string) => {
    await markStepComplete(stepId);
  }, [markStepComplete]);

  const dismissGuide = useCallback(async () => {
    setDismissed(true);
    await updateProgress(completedSteps, true);
  }, [completedSteps, updateProgress]);

  const resetGuide = useCallback(async () => {
    setDismissed(false);
    setCompletedSteps([]);
    await updateProgress([], false);
  }, [updateProgress]);

  const goToStep = useCallback((step: OnboardingStep) => {
    navigate(`${basePath}${step.navigateTo}`);
  }, [navigate, basePath]);

  const currentStepIndex = useMemo(() => {
    return ONBOARDING_STEPS.findIndex(s => !completedSteps.includes(s.id));
  }, [completedSteps]);

  // Check if user is currently on the page for a given step
  const isOnStepPage = useCallback((step: OnboardingStep) => {
    const fullPath = `${basePath}${step.navigateTo}`;
    const targetPath = fullPath.split("?")[0];
    const targetTab = step.tabId;
    const currentPath = location.pathname;
    const currentTab = new URLSearchParams(location.search).get("tab");

    if (currentPath !== targetPath) return false;
    if (targetTab && currentTab !== targetTab) return false;
    return true;
  }, [basePath, location.pathname, location.search]);

  const allComplete = completedSteps.length >= ONBOARDING_STEPS.length;
  const isVisible = !isLoading && !dismissed && !allComplete && !!tenantId && !!user;

  const currentStep = currentStepIndex >= 0 ? ONBOARDING_STEPS[currentStepIndex] : null;
  const isOnCurrentStepPage = currentStep ? isOnStepPage(currentStep) : false;

  return {
    steps: ONBOARDING_STEPS,
    completedSteps,
    dismissed,
    isLoading,
    currentStepIndex,
    currentStep,
    isOnCurrentStepPage,
    allComplete,
    isVisible,
    markStepComplete,
    skipStep,
    dismissGuide,
    resetGuide,
    goToStep,
    isOnStepPage,
  };
}
