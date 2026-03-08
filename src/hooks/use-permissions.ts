import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./use-auth";
import { useTenant } from "@/contexts/TenantContext";

export function usePermissions() {
  const { user, isSuperAdmin: authIsSuperAdmin } = useAuth();
  const { tenantId } = useTenant();

  // Get user's role name in current tenant
  const { data: userRole, isLoading: isLoadingRole } = useQuery({
    queryKey: ["user-role", user?.id, tenantId],
    queryFn: async () => {
      if (!user?.id || !tenantId) return null;
      if (authIsSuperAdmin) return "super_admin";

      const { data, error } = await supabase.rpc("get_user_role", {
        _user_id: user.id,
        _tenant_id: tenantId,
      });
      if (error) {
        console.error("Failed to get user role:", error);
        return null;
      }
      return data as string | null;
    },
    enabled: !!user?.id && !!tenantId,
    staleTime: 5 * 60 * 1000, // 5 min
  });

  // Get user's permission keys
  const { data: permissions = [], isLoading: isLoadingPermissions } = useQuery({
    queryKey: ["user-permissions", user?.id, tenantId],
    queryFn: async () => {
      if (!user?.id) return [];

      // Super admins have all permissions
      if (authIsSuperAdmin) {
        const { data: allPerms } = await supabase
          .from("permissions" as any)
          .select("key");
        return (allPerms || []).map((p: any) => p.key as string);
      }

      if (!tenantId) return [];

      // Get via tenant_users -> role_permissions -> permissions
      const { data: tenantUser } = await supabase
        .from("tenant_users" as any)
        .select("role_id")
        .eq("tenant_id", tenantId)
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (!tenantUser) return [];

      const { data: rolePerms } = await supabase
        .from("role_permissions" as any)
        .select("permission_id, permissions:permissions(key)")
        .eq("role_id", (tenantUser as any).role_id);

      return (rolePerms || [])
        .map((rp: any) => rp.permissions?.key)
        .filter(Boolean) as string[];
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });

  const hasPermission = (key: string): boolean => {
    if (authIsSuperAdmin) return true;
    return permissions.includes(key);
  };

  const isSuperAdmin = authIsSuperAdmin || userRole === "super_admin";
  const isAdmin = isSuperAdmin || userRole === "admin";
  const isStaff = userRole === "staff";

  return {
    userRole,
    permissions,
    hasPermission,
    isSuperAdmin,
    isAdmin,
    isStaff,
    isLoading: isLoadingRole || isLoadingPermissions,
  };
}
