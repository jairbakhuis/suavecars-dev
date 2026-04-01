import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

interface TenantContextType {
  tenantId: string | null;
  tenantSlug: string | null;
  tenantName: string | null;
  tenantLogoUrl: string | null;
  tenantCustomDomain: string | null;
  subscriptionStatus: string | null;
  analyticsEnabled: boolean;
  integrationsEnabled: boolean;
  zohoConnected: boolean;
  setupWizardCompleted: boolean;
  isLoading: boolean;
  error: string | null;
}

const defaultState: TenantContextType = {
  tenantId: null,
  tenantSlug: null,
  tenantName: null,
  tenantLogoUrl: null,
  tenantCustomDomain: null,
  subscriptionStatus: null,
  analyticsEnabled: false,
  integrationsEnabled: false,
  zohoConnected: false,
  setupWizardCompleted: true,
  isLoading: true,
  error: null,
};

const TenantContext = createContext<TenantContextType>(defaultState);

export function useTenant() {
  return useContext(TenantContext);
}

/**
 * Resolves tenant from:
 * 1. URL slug param (:slug in /t/:slug/...)
 * 2. Custom domain (window.location.hostname)
 */
export function TenantProvider({ children, slugOverride }: { children: ReactNode; slugOverride?: string }) {
  const { slug: paramSlug } = useParams<{ slug: string }>();
  const slug = slugOverride || paramSlug;
  const [state, setState] = useState<TenantContextType>(defaultState);

  useEffect(() => {
    resolveTenant();
  }, [slug]);

  const resolveTenant = async () => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      // Use tenants_public view (safe column subset, no sensitive data exposed)
      let query = supabase
        .from("tenants_public" as any)
        .select("id, name, slug, logo_url, custom_domain, subscription_status, analytics_enabled, integrations_enabled, zoho_connected, setup_wizard_completed");

      if (slug) {
        query = query.eq("slug", slug);
      } else {
        const hostname = window.location.hostname;
        if (
          hostname === "localhost" ||
          hostname.includes("lovable.app") ||
          hostname.includes("lovableproject.com")
        ) {
          setState({
            ...defaultState,
            isLoading: false,
            error: "No tenant context",
          });
          return;
        }
        query = query.eq("custom_domain", hostname);
      }

      const { data, error } = await query.single();

      if (error || !data) {
        setState({
          ...defaultState,
          isLoading: false,
          error: "Tenant not found",
        });
        return;
      }

      const tenant = data as any;

      if (tenant.name) {
        document.title = `${tenant.name} — Admin`;
      }

      setState({
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        tenantName: tenant.name,
        tenantLogoUrl: tenant.logo_url,
        tenantCustomDomain: tenant.custom_domain || null,
        subscriptionStatus: tenant.subscription_status,
        analyticsEnabled: tenant.analytics_enabled ?? false,
        integrationsEnabled: tenant.integrations_enabled ?? false,
        zohoConnected: tenant.zoho_connected ?? false,
        setupWizardCompleted: tenant.setup_wizard_completed ?? true,
        isLoading: false,
        error: null,
      });
    } catch {
      setState({
        ...defaultState,
        isLoading: false,
        error: "Failed to resolve tenant",
      });
    }
  };

  return (
    <TenantContext.Provider value={state}>{children}</TenantContext.Provider>
  );
}
