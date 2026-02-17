import { useState, useEffect, createContext, useContext, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

interface CustomDomainContextType {
  isCustomDomain: boolean;
  tenantSlug: string | null;
  isLoading: boolean;
}

const CustomDomainContext = createContext<CustomDomainContextType>({
  isCustomDomain: false,
  tenantSlug: null,
  isLoading: true,
});

export function useCustomDomain() {
  return useContext(CustomDomainContext);
}

/**
 * Detects if the app is being accessed via a tenant's custom domain.
 * If so, resolves the tenant slug so routes can be rendered in tenant context.
 */
export function CustomDomainDetector({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CustomDomainContextType>({
    isCustomDomain: false,
    tenantSlug: null,
    isLoading: true,
  });

  useEffect(() => {
    const hostname = window.location.hostname;

    // Skip for localhost and Lovable preview/published domains
    if (
      hostname === "localhost" ||
      hostname.includes("lovable.app") ||
      hostname.includes("lovableproject.com") ||
      !hostname.includes(".")
    ) {
      setState({ isCustomDomain: false, tenantSlug: null, isLoading: false });
      return;
    }

    // Check if this hostname matches a tenant's custom domain
    supabase
      .from("tenants_public")
      .select("slug")
      .eq("custom_domain", hostname)
      .single()
      .then(({ data, error }) => {
        if (data?.slug && !error) {
          setState({
            isCustomDomain: true,
            tenantSlug: data.slug,
            isLoading: false,
          });
        } else {
          setState({ isCustomDomain: false, tenantSlug: null, isLoading: false });
        }
      });
  }, []);

  return (
    <CustomDomainContext.Provider value={state}>
      {children}
    </CustomDomainContext.Provider>
  );
}
