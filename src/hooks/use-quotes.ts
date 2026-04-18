import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export interface Quote {
  id: string;
  tenant_id: string;
  quote_number: string;
  client_id: string | null;
  vehicle_id: string | null;
  status: string;
  prospect_name: string | null;
  prospect_email: string | null;
  prospect_phone: string | null;
  valid_until: string | null;
  rental_start_date: string | null;
  rental_end_date: string | null;
  pickup_location: string | null;
  dropoff_location: string | null;
  daily_rate: number | null;
  rental_days: number | null;
  extras: any[];
  discount_amount: number | null;
  subtotal: number | null;
  tax_amount: number | null;
  total_amount: number | null;
  notes: string | null;
  sent_at: string | null;
  sent_to_email: string | null;
  accepted_at: string | null;
  declined_at: string | null;
  converted_reservation_id: string | null;
  created_at: string;
  updated_at: string;
  // Joined data
  clients?: { first_name: string; last_name: string; email: string | null } | null;
  vehicles?: { license_plate: string; car_models?: { brand: string; model: string } | null } | null;
}

function generateQuoteNumber(): string {
  const year = new Date().getFullYear();
  const chars = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `QUO-${year}-${chars}`;
}

export function useQuotes() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["quotes", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quotes")
        .select(`
          *,
          clients(first_name, last_name, email),
          vehicles(license_plate, car_models(brand, model))
        `)
        .eq("tenant_id", tenantId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as Quote[];
    },
    enabled: !!tenantId,
  });
}

export function useCreateQuote() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();

  return useMutation({
    mutationFn: async (quote: Omit<Quote, "id" | "quote_number" | "created_at" | "updated_at" | "tenant_id" | "clients" | "vehicles">) => {
      const { data, error } = await supabase
        .from("quotes")
        .insert({
          ...quote,
          quote_number: generateQuoteNumber(),
          tenant_id: tenantId!,
        } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["quotes"] });
    },
  });
}

export function useUpdateQuote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Quote> & { id: string }) => {
      const { clients, vehicles, ...safeUpdates } = updates as any;
      const { data, error } = await supabase
        .from("quotes")
        .update(safeUpdates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["quotes"] });
    },
  });
}

export function useDeleteQuote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("quotes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["quotes"] });
    },
  });
}
