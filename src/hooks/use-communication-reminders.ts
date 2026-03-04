import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export interface CommunicationReminder {
  id: string;
  tenant_id: string;
  name: string;
  reminder_type: string;
  time_value: number;
  time_unit: string;
  is_active: boolean;
  email_subject: string;
  email_body: string;
  created_at: string;
  updated_at: string;
}

export function useCommunicationReminders() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["communication-reminders", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("communication_reminders" as any)
        .select("*")
        .eq("tenant_id", tenantId!)
        .order("created_at");
      if (error) throw error;
      return data as unknown as CommunicationReminder[];
    },
    enabled: !!tenantId,
  });
}

export function useCreateCommunicationReminder() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();

  return useMutation({
    mutationFn: async (reminder: {
      name: string;
      reminder_type: string;
      time_value: number;
      time_unit: string;
      email_subject: string;
      email_body: string;
    }) => {
      const { data, error } = await supabase
        .from("communication_reminders" as any)
        .insert({ ...reminder, tenant_id: tenantId } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["communication-reminders"] });
    },
  });
}

export function useUpdateCommunicationReminder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<CommunicationReminder> & { id: string }) => {
      const { data: result, error } = await supabase
        .from("communication_reminders" as any)
        .update(data as any)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["communication-reminders"] });
    },
  });
}

export function useDeleteCommunicationReminder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("communication_reminders" as any)
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["communication-reminders"] });
    },
  });
}
