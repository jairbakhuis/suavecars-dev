import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import Auth from "@/pages/admin/Auth";
import { Loader2 } from "lucide-react";
import { useState } from "react";

export default function LoginRedirect() {
  const navigate = useNavigate();
  const { user, isSuperAdmin, isAdmin, tenantMemberships, isLoading } = useAuth();
  const [resolving, setResolving] = useState(false);

  useEffect(() => {
    if (isLoading || !user) return;

    if (isSuperAdmin && tenantMemberships.length === 0) {
      navigate("/admin", { replace: true });
      return;
    }

    // Tenant member (owner/admin/staff) or super admin with tenant: resolve slug and redirect
    if (tenantMemberships.length > 0) {
      setResolving(true);
      const tenantId = tenantMemberships[0].tenant_id;
      supabase
        .from("tenants")
        .select("slug")
        .eq("id", tenantId)
        .single()
        .then(({ data }) => {
          if (data?.slug) {
            navigate(`/t/${data.slug}/admin`, { replace: true });
          } else if (isSuperAdmin) {
            navigate("/admin", { replace: true });
          }
          setResolving(false);
        });
      return;
    }

    // Super admin without tenant memberships
    if (isSuperAdmin) {
      navigate("/admin", { replace: true });
      return;
    }

    // Authenticated but no role — stay on login page
    // Don't redirect to /admin which requires super admin
  }, [user, isSuperAdmin, isAdmin, tenantMemberships, isLoading, navigate]);

  if (isLoading || resolving) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Auth />;

  // User is authenticated but hasn't been redirected yet — show loader
  // This handles the race condition where roles are still being fetched
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
}
