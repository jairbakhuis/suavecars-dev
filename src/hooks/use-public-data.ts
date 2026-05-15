import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import type { Tables } from "@/integrations/supabase/types";
import { getBufferedEndTime } from "@/lib/buffer-utils";

type AvailabilityRow = { id?: string; vehicle_id?: string; start_date: string; end_date: string };

// Type for vehicle with joined car model (used by public views)
type PublicVehicle = {
  id: string;
  status: string;
  tenant_id: string | null;
  car_model_id?: string;
  car_model?: Tables<"car_models"> | null;
};

// Helper to fetch buffer settings for a tenant
async function fetchBufferSettings(tenantId: string | null) {
  if (!tenantId) return { bufferHours: 0, closingTime: null as string | null, openingTime: null as string | null };
  
  const { data: bufferSetting } = await supabase
    .from("business_settings")
    .select("value")
    .eq("tenant_id", tenantId)
    .eq("key", "operational_buffer_hours")
    .maybeSingle();
  
  const bufferHours = parseFloat(bufferSetting?.value || "0") || 0;
  
  // Fetch first active location for opening/closing times as default
  let closingTime: string | null = null;
  let openingTime: string | null = null;
  
  if (bufferHours > 0) {
    const { data: locations } = await supabase
      .from("pickup_locations")
      .select("opening_time, closing_time")
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .limit(1);
    
    if (locations && locations.length > 0) {
      openingTime = locations[0].opening_time;
      closingTime = locations[0].closing_time;
    }
  }
  
  return { bufferHours, closingTime, openingTime };
}

// Fetch car models with public read access
export function usePublicCarModels() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["public-car-models", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("car_models")
        .select("*")
        .eq("is_placeholder", false)
        .order("brand", { ascending: true });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
}

// Fetch available vehicles with their car models (uses restricted view to hide VIN/license plate)
export function usePublicVehicles() {
  const { tenantId } = useTenant();
  return useQuery<PublicVehicle[]>({
    queryKey: ["public-vehicles", tenantId],
    queryFn: async () => {
      let query = supabase
        .from("vehicles_public" as any)
        .select(`
          id, status, car_model_id, tenant_id,
          car_model:car_models(id, brand, model, category, daily_rate, image_url, seats, luggage_capacity, transmission, fuel_type, features, deposit_amount, is_placeholder)
        `)
        .neq("status", "maintenance")
        .neq("status", "reserved")
        .neq("status", "sold")
        .eq("hidden_from_website", false)
        .eq("is_placeholder", false);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      // Defensive: also filter out placeholder car models
      return ((data || []) as unknown as PublicVehicle[]).filter(
        (v) => !(v as any).car_model?.is_placeholder
      );
    },
  });
}

// Fetch active pickup locations
export function usePublicLocations() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["public-locations", tenantId],
    queryFn: async () => {
      let query = supabase.from("pickup_locations").select("*").eq("is_active", true).order("name", { ascending: true });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
}

// Fetch active car categories with icons
export function usePublicCarCategories() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["public-car-categories", tenantId],
    queryFn: async () => {
      let query = supabase.from("car_categories").select("id, name, icon").eq("is_active", true).order("sort_order", { ascending: true });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as { id: string; name: string; icon: string | null }[];
    },
  });
}

// Fetch active config options with icons
export function usePublicConfigOptions() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["public-config-options", tenantId],
    queryFn: async () => {
      let query = supabase.from("config_options").select("id, category, value, label, icon").eq("is_active", true).order("sort_order", { ascending: true });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data as { id: string; category: string; value: string; label: string; icon: string | null }[];
    },
  });
}

// Fetch active rental extras
export function usePublicExtras() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["public-extras", tenantId],
    queryFn: async () => {
      let query = supabase.from("rental_extras").select("*").eq("is_active", true).order("name", { ascending: true });
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
}

// Fetch seasons for pricing calculations
export function usePublicSeasons() {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["public-seasons", tenantId],
    queryFn: async () => {
      let query = supabase.from("seasons").select("*").eq("is_active", true);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
}

// Check vehicle availability for given dates (with buffer)
export function useVehicleAvailability(
  vehicleId: string | undefined,
  startDate: Date | undefined,
  endDate: Date | undefined
) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["vehicle-availability", vehicleId, startDate?.toISOString(), endDate?.toISOString(), tenantId],
    queryFn: async () => {
      if (!vehicleId || !startDate || !endDate) return true;
      
      const { bufferHours, closingTime, openingTime } = await fetchBufferSettings(tenantId);
      
      const start = new Date(startDate);
      const end = new Date(endDate);

      // Fetch wider range to account for buffer
      const fetchStart = new Date(start);
      fetchStart.setDate(fetchStart.getDate() - 2); // 2 days before to catch buffered reservations

      const { data: reservations, error } = await supabase
        .from("reservations_availability" as any)
        .select("id, start_date, end_date")
        .eq("vehicle_id", vehicleId)
        .or(`and(start_date.lte.${end.toISOString()},end_date.gte.${fetchStart.toISOString()})`);

      if (error) throw error;
      const rows = (reservations || []) as unknown as AvailabilityRow[];
      if (rows.length === 0) return true;
      
      // Check with buffer applied
      return !rows.some(res => {
        const resStart = new Date(res.start_date);
        const resEnd = new Date(res.end_date);
        const bufferedEnd = getBufferedEndTime(resEnd, bufferHours, closingTime, openingTime);
        // Overlap: proposed start < bufferedEnd AND proposed end > resStart
        return start < bufferedEnd && end > resStart;
      });
    },
    enabled: !!vehicleId && !!startDate && !!endDate,
  });
}

// Fetch a single car model with its details
export function usePublicCarModel(modelId: string | undefined) {
  return useQuery({
    queryKey: ["public-car-model", modelId],
    queryFn: async () => {
      if (!modelId) return null;
      const { data, error } = await supabase.from("car_models").select("*").eq("id", modelId).single();
      if (error) throw error;
      return data;
    },
    enabled: !!modelId,
  });
}

// Check car model availability for given dates (with buffer)
export function useCarModelAvailability(
  modelId: string | undefined,
  startDate: Date | undefined,
  endDate: Date | undefined
) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["car-model-availability", modelId, startDate?.toISOString(), endDate?.toISOString(), tenantId],
    queryFn: async () => {
      if (!modelId || !startDate || !endDate) return { available: true, availableVehicleId: null };

      const { bufferHours, closingTime, openingTime } = await fetchBufferSettings(tenantId);

      let vehicleQuery = supabase.from("vehicles").select("id, status, status_start_date, status_end_date").eq("car_model_id", modelId).neq("status", "sold");
      if (tenantId) vehicleQuery = vehicleQuery.eq("tenant_id", tenantId);
      const { data: vehicles, error: vehiclesError } = await vehicleQuery;
      if (vehiclesError) throw vehiclesError;
      if (!vehicles || vehicles.length === 0) return { available: false, availableVehicleId: null };

      const start = new Date(startDate);
      const end = new Date(endDate);

      const fetchStart = new Date(start);
      fetchStart.setDate(fetchStart.getDate() - 2);

      const vehicleIds = (vehicles as any[]).map(v => v.id);
      const { data: reservations, error: resError } = await supabase
        .from("reservations_availability" as any)
        .select("vehicle_id, start_date, end_date")
        .in("vehicle_id", vehicleIds)
        .or(`and(start_date.lte.${end.toISOString()},end_date.gte.${fetchStart.toISOString()})`);
      if (resError) throw resError;
      const resRows = (reservations || []) as unknown as AvailabilityRow[];

      const unavailableVehicleIds = new Set<string>();
      for (const vehicle of (vehicles as any[])) {
        // Check status-based blocks (maintenance/reserved with date ranges)
        if (["maintenance", "reserved"].includes(vehicle.status)) {
          if (!vehicle.status_end_date) {
            unavailableVehicleIds.add(vehicle.id);
            continue;
          }
          const statusEnd = new Date(vehicle.status_end_date);
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          if (statusEnd >= today) {
            const statusStart = vehicle.status_start_date ? new Date(vehicle.status_start_date) : new Date();
            if (start <= statusEnd && end >= statusStart) {
              unavailableVehicleIds.add(vehicle.id);
              continue;
            }
          }
        }

        const vehicleReservations = resRows.filter(r => r.vehicle_id === vehicle.id);
        const hasConflict = vehicleReservations.some(res => {
          const resStart = new Date(res.start_date);
          const resEnd = new Date(res.end_date);
          const bufferedEnd = getBufferedEndTime(resEnd, bufferHours, closingTime, openingTime);
          return start < bufferedEnd && end > resStart;
        });
        if (hasConflict) unavailableVehicleIds.add(vehicle.id);
      }

      const availableVehicle = (vehicles as any[]).find(v => !unavailableVehicleIds.has(v.id));

      return {
        available: !!availableVehicle,
        availableVehicleId: availableVehicle?.id || null
      };
    },
    enabled: !!modelId && !!startDate && !!endDate,
  });
}

// Fetch a single vehicle with its car model details (uses restricted view)
export function usePublicVehicle(vehicleId: string | undefined) {
  return useQuery<PublicVehicle | null>({
    queryKey: ["public-vehicle", vehicleId],
    queryFn: async () => {
      if (!vehicleId) return null;
      const { data, error } = await supabase
        .from("vehicles_public" as any)
        .select(`
          id, status, tenant_id,
          car_model:car_models(id, brand, model, category, daily_rate, weekly_discount_percentage, monthly_discount_percentage, deposit_amount, image_url, seats, luggage_capacity, transmission, fuel_type, features, year)
        `)
        .eq("id", vehicleId)
        .eq("hidden_from_website", false)
        .eq("is_placeholder", false)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as PublicVehicle;
    },
    enabled: !!vehicleId,
  });
}

// Fetch reservations for availability checking (all vehicles)
export function usePublicReservations(startDate?: Date, endDate?: Date) {
  return useQuery({
    queryKey: ["public-reservations", startDate?.toISOString(), endDate?.toISOString()],
    queryFn: async () => {
      if (!startDate || !endDate) return [];
      const start = new Date(startDate);
      const end = new Date(endDate);

      const { data, error } = await supabase
        .from("reservations_availability" as any)
        .select("vehicle_id, start_date, end_date")
        .or(`and(start_date.lte.${end.toISOString()},end_date.gte.${start.toISOString()})`);

      if (error) throw error;
      return (data || []) as unknown as AvailabilityRow[];
    },
    enabled: !!startDate && !!endDate,
  });
}

// Fetch available car models for given dates (with buffer)
export function useAvailableCarModels(startDate?: Date, endDate?: Date) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["available-car-models", startDate?.toISOString(), endDate?.toISOString(), tenantId],
    queryFn: async () => {
      let modelsQuery = supabase
        .from("car_models")
        .select("*")
        .eq("is_placeholder", false)
        .order("brand", { ascending: true });
      if (tenantId) modelsQuery = modelsQuery.eq("tenant_id", tenantId);
      const { data: carModels, error: modelsError } = await modelsQuery;
      if (modelsError) throw modelsError;
      if (!carModels) return [];
      if (!startDate || !endDate) return carModels;

      const { bufferHours, closingTime, openingTime } = await fetchBufferSettings(tenantId);

      const start = new Date(startDate);
      const end = new Date(endDate);

      const fetchStart = new Date(start);
      fetchStart.setDate(fetchStart.getDate() - 2);

      let vehiclesQuery = supabase.from("vehicles").select("id, car_model_id, status, status_start_date, status_end_date").neq("status", "sold").eq("hidden_from_website", false).eq("is_placeholder", false);
      if (tenantId) vehiclesQuery = vehiclesQuery.eq("tenant_id", tenantId);
      const { data: vehicles, error: vehiclesError } = await vehiclesQuery;
      if (vehiclesError) throw vehiclesError;
      if (!vehicles || vehicles.length === 0) return [];

      const vehicleIds = (vehicles as any[]).map(v => v.id);
      const { data: reservations, error: resError } = await supabase
        .from("reservations_availability" as any)
        .select("vehicle_id, start_date, end_date")
        .in("vehicle_id", vehicleIds)
        .or(`and(start_date.lte.${end.toISOString()},end_date.gte.${fetchStart.toISOString()})`);

      if (resError) throw resError;
      const resRows = (reservations || []) as unknown as AvailabilityRow[];

      const unavailableVehicleIds = new Set<string>();
      for (const vehicle of (vehicles as any[])) {
        // Check if vehicle has a status-based block (maintenance/reserved) that overlaps
        if (["maintenance", "reserved"].includes(vehicle.status)) {
          if (!vehicle.status_end_date) {
            // Indefinitely blocked
            unavailableVehicleIds.add(vehicle.id);
            continue;
          }
          const statusEnd = new Date(vehicle.status_end_date);
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          if (statusEnd >= today) {
            const statusStart = vehicle.status_start_date ? new Date(vehicle.status_start_date) : new Date();
            // Check overlap with requested dates
            if (start <= statusEnd && end >= statusStart) {
              unavailableVehicleIds.add(vehicle.id);
              continue;
            }
          }
        }

        // Check reservation conflicts
        const vehicleReservations = resRows.filter(r => r.vehicle_id === vehicle.id);
        const hasConflict = vehicleReservations.some(res => {
          const resStart = new Date(res.start_date);
          const resEnd = new Date(res.end_date);
          const bufferedEnd = getBufferedEndTime(resEnd, bufferHours, closingTime, openingTime);
          return start < bufferedEnd && end > resStart;
        });
        if (hasConflict) unavailableVehicleIds.add(vehicle.id);
      }

      const modelsWithAvailableVehicles = new Set<string>();
      (vehicles as any[]).forEach(vehicle => {
        if (!unavailableVehicleIds.has(vehicle.id)) {
          modelsWithAvailableVehicles.add(vehicle.car_model_id);
        }
      });

      return carModels.filter(model => modelsWithAvailableVehicles.has(model.id));
    },
  });
}
