import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useTenant } from "@/contexts/TenantContext";

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  navigateTo: string; // relative to basePath
  type: "settings" | "page";
  tabId?: string; // for settings tabs
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  { id: "general", title: "General Settings", description: "Business name, currency, tax, logo", navigateTo: "/settings?tab=general", type: "settings", tabId: "general" },
  { id: "website", title: "Website", description: "Public site appearance", navigateTo: "/settings?tab=website", type: "settings", tabId: "website" },
  { id: "maintenance", title: "Maintenance", description: "Maintenance intervals", navigateTo: "/settings?tab=maintenance", type: "settings", tabId: "maintenance" },
  { id: "contract", title: "Contract Template", description: "Rental contract template", navigateTo: "/settings?tab=contract", type: "settings", tabId: "contract" },
  { id: "locations", title: "Locations", description: "Pickup/return locations", navigateTo: "/settings?tab=locations", type: "settings", tabId: "locations" },
  { id: "extras", title: "Extras", description: "Add-ons like GPS, child seat", navigateTo: "/settings?tab=extras", type: "settings", tabId: "extras" },
  { id: "categories", title: "Categories", description: "Vehicle categories", navigateTo: "/settings?tab=categories", type: "settings", tabId: "categories" },
  { id: "options", title: "Config Options", description: "Fuel types, transmissions", navigateTo: "/settings?tab=options", type: "settings", tabId: "options" },
  { id: "seasons", title: "Seasons", description: "High/low season pricing", navigateTo: "/settings?tab=seasons", type: "settings", tabId: "seasons" },
  { id: "add-car-model", title: "Add Car Model", description: "Create your first car model", navigateTo: "/fleet", type: "page" },
  { id: "add-vehicle", title: "Add Vehicle", description: "Register your first vehicle", navigateTo: "/fleet", type: "page" },
  { id: "first-reservation", title: "First Reservation", description: "Create your first booking", navigateTo: "/reservations", type: "page" },
];

export function useOnboarding() {
  const { user } = useAuth();
  const { tenantId, tenantSlug } = useTenant();
  const navigate = useNavigate();
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [dismissed, setDismissed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [rowId, setRowId] = useState<string | null>(null);

  const basePath = tenantSlug ? `/${tenantSlug}/admin` : "/admin";

  // Fetch or create onboarding row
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

    // Try to fetch existing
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
      // Auto-detect completed steps
      const autoCompleted = await detectCompletedSteps();
      
      // Create new row
      const { data: newRow, error: insertError } = await supabase
        .from("onboarding_progress" as any)
        .insert({
          tenant_id: tenantId,
          user_id: user.id,
          completed_steps: autoCompleted,
          dismissed: false,
        } as any)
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

    // Check car_models
    const { count: modelCount } = await supabase
      .from("car_models")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId);
    if (modelCount && modelCount > 0) detected.push("add-car-model");

    // Check vehicles
    const { count: vehicleCount } = await supabase
      .from("vehicles")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId);
    if (vehicleCount && vehicleCount > 0) detected.push("add-vehicle");

    // Check reservations
    const { count: resCount } = await supabase
      .from("reservations")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId);
    if (resCount && resCount > 0) detected.push("first-reservation");

    return detected;
  };

  const updateProgress = useCallback(async (steps: string[], isDismissed?: boolean) => {
    if (!rowId) return;
    const update: any = { completed_steps: steps };
    if (isDismissed !== undefined) update.dismissed = isDismissed;

    await supabase
      .from("onboarding_progress" as any)
      .update(update)
      .eq("id", rowId);
  }, [rowId]);

  const markStepComplete = useCallback(async (stepId: string) => {
    if (completedSteps.includes(stepId)) return;
    const newSteps = [...completedSteps, stepId];
    setCompletedSteps(newSteps);
    await updateProgress(newSteps);
  }, [completedSteps, updateProgress]);

  const skipStep = useCallback(async (stepId: string) => {
    // Skipping = marking complete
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

  const allComplete = completedSteps.length >= ONBOARDING_STEPS.length;
  const isVisible = !isLoading && !dismissed && !allComplete && !!tenantId && !!user;

  return {
    steps: ONBOARDING_STEPS,
    completedSteps,
    dismissed,
    isLoading,
    currentStepIndex,
    allComplete,
    isVisible,
    markStepComplete,
    skipStep,
    dismissGuide,
    resetGuide,
    goToStep,
  };
}
