import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useTenant } from "@/contexts/TenantContext";
import { Check, ChevronsUpDown, Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";

interface TenantInfo {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
}

export function TenantSwitcher() {
  const { tenantMemberships, isSuperAdmin } = useAuth();
  const { tenantId: currentTenantId } = useTenant();
  const navigate = useNavigate();
  const [tenants, setTenants] = useState<TenantInfo[]>([]);

  useEffect(() => {
    if (tenantMemberships.length === 0 && !isSuperAdmin) return;

    const fetchTenants = async () => {
      const tenantIds = tenantMemberships.map((m) => m.tenant_id);
      if (tenantIds.length === 0) return;

      const { data } = await supabase
        .from("tenants")
        .select("id, name, slug, logo_url")
        .in("id", tenantIds);

      if (data) setTenants(data);
    };

    fetchTenants();
  }, [tenantMemberships, isSuperAdmin]);

  // Don't show switcher if user only has one tenant and isn't super admin
  // Show if super admin (always needs platform option) or if multiple tenants
  if (tenants.length <= 1 && !isSuperAdmin) return null;

  const handleSwitch = (slug: string) => {
    navigate(`/${slug}/admin`);
  };

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Building2 className="mr-2 h-4 w-4" />
        Switch Account
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-[200px]">
        {tenants.map((tenant) => (
          <DropdownMenuItem
            key={tenant.id}
            onClick={() => handleSwitch(tenant.slug)}
            className="flex items-center gap-2"
          >
            {tenant.logo_url ? (
              <img
                src={tenant.logo_url}
                alt={tenant.name}
                className="h-5 w-5 rounded object-contain"
              />
            ) : (
              <Building2 className="h-5 w-5 text-muted-foreground" />
            )}
            <span className="flex-1 truncate">{tenant.name}</span>
            {tenant.id === currentTenantId && (
              <Check className="h-4 w-4 text-primary" />
            )}
          </DropdownMenuItem>
        ))}
        {isSuperAdmin && (
          <DropdownMenuItem
            onClick={() => navigate("/admin")}
            className="flex items-center gap-2 border-t"
          >
            <ChevronsUpDown className="h-5 w-5 text-muted-foreground" />
            <span>Platform Admin</span>
            {!currentTenantId && (
              <Check className="h-4 w-4 text-primary" />
            )}
          </DropdownMenuItem>
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
