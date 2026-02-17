import { useTenant } from "@/contexts/TenantContext";
import { useCustomDomain } from "@/components/routing/CustomDomainDetector";

/**
 * Returns the base path for tenant-scoped routes.
 * On custom domains, returns "" (routes are at root).
 * On slug-based routing, returns "/:slug".
 */
export function useBasePath() {
  const { tenantSlug } = useTenant();
  const { isCustomDomain } = useCustomDomain();

  if (isCustomDomain) return "";
  return tenantSlug ? `/${tenantSlug}` : "";
}

/**
 * Returns the base path for tenant admin routes.
 * On custom domains, returns "/admin".
 * On slug-based routing, returns "/:slug/admin".
 */
export function useAdminBasePath() {
  const { tenantSlug } = useTenant();
  const { isCustomDomain } = useCustomDomain();

  if (isCustomDomain) return "/admin";
  return tenantSlug ? `/${tenantSlug}/admin` : "/admin";
}
