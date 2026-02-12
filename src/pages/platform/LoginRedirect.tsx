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

    if (isSuperAdmin) {
      navigate("/admin", { replace: true });
      return;
    }

    // Tenant admin: resolve tenant slug and redirect
    if (isAdmin && tenantMemberships.length > 0) {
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
          } else {
            navigate("/admin", { replace: true });
          }
          setResolving(false);
        });
      return;
    }

    // Authenticated but no role
    navigate("/admin", { replace: true });
  }, [user, isSuperAdmin, isAdmin, tenantMemberships, isLoading, navigate]);

  if (isLoading || resolving) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (user) return null;
  return <Auth />;
}
