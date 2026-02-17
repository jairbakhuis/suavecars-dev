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

/**
 * Returns the full public site URL for the tenant.
 * If the tenant has a custom domain, returns the full URL (e.g., https://carrental.bakhuismc.com).
 * Otherwise returns the relative slug-based path.
 */
export function usePublicSiteUrl() {
  const { tenantSlug, tenantCustomDomain } = useTenant();
  const { isCustomDomain } = useCustomDomain();

  // Already on the custom domain — just go to root
  if (isCustomDomain) return "/";

  // On platform domain but tenant has a custom domain — link to it
  if (tenantCustomDomain && tenantCustomDomain.includes(".")) {
    return `https://${tenantCustomDomain}`;
  }

  // Fallback to slug-based path
  return tenantSlug ? `/${tenantSlug}` : "/";
}
