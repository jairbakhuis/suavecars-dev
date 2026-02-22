import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Reservation } from "./use-reservations";
import { useTenant } from "@/contexts/TenantContext";

export interface Contract {
  id: string;
  contract_number: string;
  reservation_id: string;
  signed_at: string | null;
  start_mileage: number | null;
  end_mileage: number | null;
  fuel_level_start: string | null;
  fuel_level_end: string | null;
  additional_drivers: string[] | null;
  insurance_type: string | null;
  terms_accepted: boolean | null;
  signature_url: string | null;
  signed_document_url: string | null;
  document_locked_at: string | null;
  pickup_document_url: string | null;
  return_document_url: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  reservations?: Reservation;
}

export function useContracts() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["contracts", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("contracts")
        .select(`*, reservations(*, vehicles(*, car_models(*)), clients(*))`)
        .order("created_at", { ascending: false });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as Contract[];
    },
  });
}

export function useContract(id: string) {
  return useQuery({
    queryKey: ["contracts", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contracts")
        .select(`
          *,
          reservations(*, vehicles(*, car_models(*)), clients(*))
        `)
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as Contract;
    },
    enabled: !!id,
  });
}

function generateContractNumber(): string {
  const prefix = "CTR";
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${timestamp}-${random}`;
}

export function useCreateContract() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (contract: Omit<Contract, "id" | "contract_number" | "created_at" | "updated_at" | "reservations">) => {
      const { data, error } = await supabase
        .from("contracts")
        .insert({
          ...contract,
          contract_number: generateContractNumber(),
          tenant_id: tenantId,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
    },
  });
}

export function useUpdateContract() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Contract> & { id: string }) => {
      const { data, error } = await supabase
        .from("contracts")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
    },
  });
}

export function useDeleteContract() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("contracts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
    },
  });
}
