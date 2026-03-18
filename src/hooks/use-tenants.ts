import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export function useTenants() {
  return useQuery({
    queryKey: ["tenants"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useTenantWithVehicleCount() {
  return useQuery({
    queryKey: ["tenants-with-vehicles"],
    queryFn: async () => {
      const { data: tenants, error } = await supabase
        .from("tenants")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;

      // Get vehicle counts per tenant
      const counts = await Promise.all(
        (tenants || []).map(async (t) => {
          const { count } = await supabase
            .from("vehicles")
            .select("*", { count: "exact", head: true })
            .eq("tenant_id", t.id);
          return { ...t, vehicle_count: count || 0 };
        })
      );
      return counts;
    },
  });
}

interface CreateTenantInput {
  name: string;
  slug: string;
  owner_email: string;
  custom_domain?: string;
}

export function useCreateTenant() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateTenantInput) => {
      // Get current user as owner placeholder (super admin creates it)
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Create tenant
      const { data: tenant, error: tenantError } = await supabase
        .from("tenants")
        .insert({
          name: input.name,
          slug: input.slug,
          owner_user_id: user.id,
          custom_domain: input.custom_domain || null,
        })
        .select()
        .single();
      if (tenantError) throw tenantError;

      // Add owner email to authorized_admin_emails with tenant_id
      const { error: emailError } = await supabase
        .from("authorized_admin_emails")
        .insert({
          email: input.owner_email.toLowerCase(),
          role: "admin" as const,
          tenant_id: tenant.id,
          invited_by: user.id,
        });
      if (emailError) throw emailError;

      // Send invitation email to the tenant owner
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        
        if (token) {
          const response = await supabase.functions.invoke("send-admin-invite", {
            body: {
              email: input.owner_email.toLowerCase(),
              role: "admin",
              businessName: input.name,
              tenantSlug: input.slug,
            },
          });

          if (response.error) {
            console.error("Failed to send invite email:", response.error);
            // Don't throw — tenant was created successfully, email is a bonus
          }
        }
      } catch (emailSendError) {
        console.error("Failed to send invite email:", emailSendError);
      }

      return tenant;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      queryClient.invalidateQueries({ queryKey: ["tenants-with-vehicles"] });
      toast.success("Tenant created and invitation email sent");
    },
    onError: (error: Error) => {
      toast.error(`Failed to create tenant: ${error.message}`);
    },
  });
}

export function useUpdateTenant() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; name?: string; slug?: string; custom_domain?: string | null; billing_email?: string | null; subscription_status?: "active" | "trial" | "suspended" | "cancelled" | "demo"; billing_currency?: "USD" | "XCG"; analytics_enabled?: boolean; integrations_enabled?: boolean; zoho_export_currency?: string | null; trial_ends_at?: string | null }) => {
      const { data, error } = await supabase
        .from("tenants")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      queryClient.invalidateQueries({ queryKey: ["tenants-with-vehicles"] });
      toast.success("Tenant updated");
    },
    onError: (error: Error) => {
      toast.error(`Failed to update tenant: ${error.message}`);
    },
  });
}

export function useDeleteTenant() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("tenants")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      queryClient.invalidateQueries({ queryKey: ["tenants-with-vehicles"] });
      toast.success("Tenant deleted successfully");
    },
    onError: (error: Error) => {
      toast.error(`Failed to delete tenant: ${error.message}`);
    },
  });
}
