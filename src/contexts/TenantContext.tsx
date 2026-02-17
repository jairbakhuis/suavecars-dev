import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

interface TenantContextType {
  tenantId: string | null;
  tenantSlug: string | null;
  tenantName: string | null;
  tenantLogoUrl: string | null;
  tenantCustomDomain: string | null;
  isLoading: boolean;
  error: string | null;
}

const TenantContext = createContext<TenantContextType>({
  tenantId: null,
  tenantSlug: null,
  tenantName: null,
  tenantLogoUrl: null,
  tenantCustomDomain: null,
  isLoading: true,
  error: null,
});

export function useTenant() {
  return useContext(TenantContext);
}

/**
 * Resolves tenant from:
 * 1. URL slug param (:slug in /t/:slug/...)
 * 2. Custom domain (window.location.hostname)
 */
export function TenantProvider({ children }: { children: ReactNode }) {
  const { slug } = useParams<{ slug: string }>();
  const [state, setState] = useState<TenantContextType>({
    tenantId: null,
    tenantSlug: null,
    tenantName: null,
    tenantLogoUrl: null,
    tenantCustomDomain: null,
    isLoading: true,
    error: null,
  });

  useEffect(() => {
    resolveTenant();
  }, [slug]);

  const resolveTenant = async () => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      let query = supabase.from("tenants_public").select("id, name, slug, logo_url, custom_domain");

      if (slug) {
        // Resolve by URL slug
        query = query.eq("slug", slug);
      } else {
        // Resolve by custom domain
        const hostname = window.location.hostname;
        // Skip domain resolution for localhost and preview domains
        if (hostname === "localhost" || hostname.includes("lovable.app") || hostname.includes("lovableproject.com")) {
          setState({
            tenantId: null,
            tenantSlug: null,
            tenantName: null,
            tenantLogoUrl: null,
            tenantCustomDomain: null,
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
          tenantId: null,
          tenantSlug: null,
          tenantName: null,
          tenantLogoUrl: null,
          tenantCustomDomain: null,
          isLoading: false,
          error: "Tenant not found",
        });
        return;
      }

      const tenantName = data.name;
      
      // Update browser tab title with tenant name
      if (tenantName) {
        document.title = `${tenantName} — Admin`;
      }

      setState({
        tenantId: data.id,
        tenantSlug: data.slug,
        tenantName,
        tenantLogoUrl: data.logo_url,
        tenantCustomDomain: data.custom_domain || null,
        isLoading: false,
        error: null,
      });
    } catch (err) {
      setState({
        tenantId: null,
        tenantSlug: null,
        tenantName: null,
        tenantLogoUrl: null,
        tenantCustomDomain: null,
        isLoading: false,
        error: "Failed to resolve tenant",
      });
    }
  };

  return (
    <TenantContext.Provider value={state}>{children}</TenantContext.Provider>
  );
}
