import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import Auth from "@/pages/admin/Auth";

/**
 * Root page: shows login if not authenticated,
 * redirects super admins to /admin, tenant admins to their tenant panel.
 */
export default function LoginRedirect() {
  const navigate = useNavigate();
  const { user, isSuperAdmin, isAdmin, tenantMemberships, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading || !user) return;

    if (isSuperAdmin) {
      navigate("/admin", { replace: true });
      return;
    }

    // Tenant admin: redirect to first tenant
    if (isAdmin && tenantMemberships.length > 0) {
      // For now redirect to admin (tenant-scoped routing comes in Phase 4)
      navigate("/admin", { replace: true });
      return;
    }

    // Authenticated but no role — show access denied via ProtectedRoute
    navigate("/admin", { replace: true });
  }, [user, isSuperAdmin, isAdmin, tenantMemberships, isLoading, navigate]);

  if (isLoading) return null;
  if (user) return null; // Will redirect via useEffect

  // Not logged in — show the login form
  return <Auth />;
}
