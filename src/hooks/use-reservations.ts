import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Vehicle } from "./use-vehicles";
import { Client } from "./use-clients";
import { PickupLocation } from "./use-locations";
import { useTenant } from "@/contexts/TenantContext";

export type ReservationStatus = "pending" | "confirmed" | "active" | "completed" | "cancelled";

export interface Reservation {
  id: string;
  reservation_number: string;
  vehicle_id: string;
  client_id: string;
  pickup_location_id: string | null;
  return_location_id: string | null;
  start_date: string;
  end_date: string;
  actual_return_date: string | null;
  status: ReservationStatus;
  daily_rate: number;
  total_amount: number;
  deposit_amount: number | null;
  deposit_received: boolean;
  deposit_received_at: string | null;
  notes: string | null;
  local_address: string | null;
  communication_preference: string;
  pickup_location_details: string | null;
  return_location_details: string | null;
  has_separate_biller: boolean;
  biller_name: string | null;
  biller_email: string | null;
  biller_address: string | null;
  coupon_id: string | null;
  coupon_code: string | null;
  coupon_discount_amount: number | null;
  subtotal_before_discount: number | null;
  modification_count: number;
  billing_organisation_id: string | null;
  tenant_id: string | null;
  viewed_at: string | null;
  created_at: string;
  updated_at: string;
  updated_at: string;
  vehicles?: Vehicle;
  clients?: Client;
  pickup_location?: PickupLocation;
  return_location?: PickupLocation;
}

export function useReservations() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["reservations", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("reservations")
        .select(`
          *,
          vehicles(*, car_models(*)),
          clients(*),
          pickup_location:pickup_locations!reservations_pickup_location_id_fkey(*),
          return_location:pickup_locations!reservations_return_location_id_fkey(*)
        `)
        .order("start_date", { ascending: false });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as unknown as Reservation[];
    },
  });
}

export function useReservation(id: string) {
  return useQuery({
    queryKey: ["reservations", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reservations")
        .select(`
          *,
          vehicles(*, car_models(*)),
          clients(*),
          pickup_location:pickup_locations!reservations_pickup_location_id_fkey(*),
          return_location:pickup_locations!reservations_return_location_id_fkey(*)
        `)
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as unknown as Reservation;
    },
    enabled: !!id,
  });
}

export function useVehicleReservations(vehicleId: string, startDate?: Date, endDate?: Date) {
  return useQuery({
    queryKey: ["reservations", "vehicle", vehicleId, startDate, endDate],
    queryFn: async () => {
      let query = supabase
        .from("reservations")
        .select("*")
        .eq("vehicle_id", vehicleId)
        .neq("status", "cancelled");
      if (startDate) query = query.gte("end_date", startDate.toISOString());
      if (endDate) query = query.lte("start_date", endDate.toISOString());
      const { data, error } = await query;
      if (error) throw error;
      return data as Reservation[];
    },
    enabled: !!vehicleId,
  });
}

function generateReservationNumber(): string {
  const prefix = "RES";
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${timestamp}-${random}`;
}

export function useCreateReservation() {
  const queryClient = useQueryClient();
  const { tenantId } = useTenant();
  
  return useMutation({
    mutationFn: async (reservation: Omit<Reservation, "id" | "reservation_number" | "created_at" | "updated_at" | "vehicles" | "clients" | "pickup_location" | "return_location" | "tenant_id" | "modification_count">) => {
      const { data, error } = await supabase
        .from("reservations")
        .insert({
          ...reservation,
          reservation_number: generateReservationNumber(),
          tenant_id: tenantId,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reservations"] });
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
    },
  });
}

export function useUpdateReservation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Reservation> & { id: string }) => {
      const { data, error } = await supabase
        .from("reservations")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;

      if (updates.total_amount !== undefined || updates.daily_rate !== undefined) {
        const { data: invoice } = await supabase
          .from("invoices")
          .select("id, invoice_type, payment_status")
          .eq("reservation_id", id)
          .eq("invoice_type", "rental")
          .single();

        if (invoice && invoice.payment_status !== "paid") {
          await supabase
            .from("invoices")
            .update({ total_amount: data.total_amount })
            .eq("id", invoice.id);
        }
      }

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reservations"] });
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-revenue"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-comparison"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-bookings"] });
    },
  });
}

export function useDeleteReservation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("reservations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reservations"] });
      queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
      queryClient.invalidateQueries({ queryKey: ["damage-reports"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-revenue"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-comparison"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-bookings"] });
    },
  });
}
