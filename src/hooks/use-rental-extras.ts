import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";

export type ExtraCategory = "insurance" | "equipment" | "service" | "fee";
export type ExtraType = "additional_driver" | "child_seat" | "other";

export interface RentalExtra {
  id: string;
  name: string;
  description: string | null;
  daily_rate: number;
  flat_fee: number;
  category: ExtraCategory | null;
  extra_type: ExtraType;
  icon: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReservationExtra {
  id: string;
  reservation_id: string;
  rental_extra_id: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  original_price?: number | null;
  applied_price?: number | null;
  exception_type?: string | null;
  exception_id?: string | null;
  savings_amount?: number | null;
  created_at: string;
  rental_extras?: RentalExtra;
}

export function useRentalExtras() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["rental-extras", tenantId],
    queryFn: async () => {
      let query = supabase.from("rental_extras").select("*").eq("is_active", true).order("category", { ascending: true });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as RentalExtra[];
    },
  });
}

export function useAllRentalExtras() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["rental-extras", "all", tenantId],
    queryFn: async () => {
      let query = supabase.from("rental_extras").select("*").order("category", { ascending: true });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as RentalExtra[];
    },
  });
}

export function useCreateRentalExtra() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (
      extra: Omit<RentalExtra, "id" | "created_at" | "updated_at">
    ) => {
      const { data, error } = await supabase
        .from("rental_extras")
        .insert({ ...extra, ...(tenantId ? { tenant_id: tenantId } : {}) } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rental-extras"] });
    },
  });
}

export function useUpdateRentalExtra() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<RentalExtra> & { id: string }) => {
      const { data, error } = await supabase
        .from("rental_extras")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rental-extras"] });
    },
  });
}

export function useDeleteRentalExtra() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("rental_extras")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rental-extras"] });
    },
  });
}

// Reservation extras
export function useReservationExtras(reservationId: string) {
  return useQuery({
    queryKey: ["reservation-extras", reservationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reservation_extras")
        .select("*, rental_extras(*)")
        .eq("reservation_id", reservationId);
      if (error) throw error;
      return data as ReservationExtra[];
    },
    enabled: !!reservationId,
  });
}

export function useAddReservationExtra() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      extra: Omit<ReservationExtra, "id" | "created_at" | "rental_extras">
    ) => {
      const { data, error } = await supabase
        .from("reservation_extras")
        .insert(extra)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["reservation-extras", variables.reservation_id],
      });
    },
  });
}

export function useUpdateReservationExtra() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      reservationId,
      ...updates
    }: {
      id: string;
      reservationId: string;
      unit_price?: number;
      total_price?: number;
      quantity?: number;
    }) => {
      const { data, error } = await supabase
        .from("reservation_extras")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return { ...data, reservationId };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ["reservation-extras", data.reservationId],
      });
    },
  });
}

export function useRemoveReservationExtra() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      reservationId,
    }: {
      id: string;
      reservationId: string;
    }) => {
      const { error } = await supabase
        .from("reservation_extras")
        .delete()
        .eq("id", id);
      if (error) throw error;
      return reservationId;
    },
    onSuccess: (reservationId) => {
      queryClient.invalidateQueries({
        queryKey: ["reservation-extras", reservationId],
      });
    },
  });
}
