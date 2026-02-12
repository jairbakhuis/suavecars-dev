import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Fetch car models with public read access
export function usePublicCarModels() {
  return useQuery({
    queryKey: ["public-car-models"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("car_models")
        .select("*")
        .order("brand", { ascending: true });

      if (error) throw error;
      return data;
    },
  });
}

// Fetch available vehicles with their car models
export function usePublicVehicles() {
  return useQuery({
    queryKey: ["public-vehicles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicles")
        .select(`
          id,
          license_plate,
          status,
          car_model_id,
          tenant_id,
          car_model:car_models(
            id,
            brand,
            model,
            category,
            daily_rate,
            image_url,
            seats,
            transmission,
            fuel_type,
            features,
            deposit_amount
          )
        `)
        .neq("status", "maintenance");

      if (error) throw error;
      return data;
    },
  });
}

// Fetch active pickup locations
export function usePublicLocations() {
  return useQuery({
    queryKey: ["public-locations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pickup_locations")
        .select("*")
        .eq("is_active", true)
        .order("name", { ascending: true });

      if (error) throw error;
      return data;
    },
  });
}

// Fetch active rental extras
export function usePublicExtras() {
  return useQuery({
    queryKey: ["public-extras"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_extras")
        .select("*")
        .eq("is_active", true)
        .order("name", { ascending: true });

      if (error) throw error;
      return data;
    },
  });
}

// Fetch seasons for pricing calculations
export function usePublicSeasons() {
  return useQuery({
    queryKey: ["public-seasons"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("seasons")
        .select("*")
        .eq("is_active", true);

      if (error) throw error;
      return data;
    },
  });
}

// Check vehicle availability for given dates
export function useVehicleAvailability(
  vehicleId: string | undefined,
  startDate: Date | undefined,
  endDate: Date | undefined
) {
  return useQuery({
    queryKey: ["vehicle-availability", vehicleId, startDate?.toISOString(), endDate?.toISOString()],
    queryFn: async () => {
      if (!vehicleId || !startDate || !endDate) return true;

      // Normalize dates to start/end of day
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);

      const { data: reservations, error } = await supabase
        .from("reservations")
        .select("id, start_date, end_date")
        .eq("vehicle_id", vehicleId)
        .not("status", "in", '("cancelled","completed")')
        .or(`and(start_date.lte.${end.toISOString()},end_date.gte.${start.toISOString()})`);

      if (error) throw error;

      // Vehicle is available if no overlapping reservations exist
      return !reservations || reservations.length === 0;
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

      const { data, error } = await supabase
        .from("car_models")
        .select("*")
        .eq("id", modelId)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!modelId,
  });
}

// Check car model availability for given dates (checks if ANY vehicle of that model is available)
export function useCarModelAvailability(
  modelId: string | undefined,
  startDate: Date | undefined,
  endDate: Date | undefined
) {
  return useQuery({
    queryKey: ["car-model-availability", modelId, startDate?.toISOString(), endDate?.toISOString()],
    queryFn: async () => {
      if (!modelId || !startDate || !endDate) return { available: true, availableVehicleId: null };

      // Get all vehicles of this model
      const { data: vehicles, error: vehiclesError } = await supabase
        .from("vehicles")
        .select("id")
        .eq("car_model_id", modelId)
        .neq("status", "maintenance");

      if (vehiclesError) throw vehiclesError;
      if (!vehicles || vehicles.length === 0) return { available: false, availableVehicleId: null };

      // Normalize dates
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);

      // Get all reservations that overlap with the date range for these vehicles
      const vehicleIds = vehicles.map(v => v.id);
      const { data: reservations, error: resError } = await supabase
        .from("reservations")
        .select("vehicle_id")
        .in("vehicle_id", vehicleIds)
        .not("status", "in", '("cancelled","completed")')
        .or(`and(start_date.lte.${end.toISOString()},end_date.gte.${start.toISOString()})`);

      if (resError) throw resError;

      // Find vehicles that are NOT reserved during this period
      const reservedVehicleIds = new Set(reservations?.map(r => r.vehicle_id) || []);
      const availableVehicle = vehicles.find(v => !reservedVehicleIds.has(v.id));

      return {
        available: !!availableVehicle,
        availableVehicleId: availableVehicle?.id || null
      };
    },
    enabled: !!modelId && !!startDate && !!endDate,
  });
}

// Fetch a single vehicle with its car model details (kept for backward compatibility)
export function usePublicVehicle(vehicleId: string | undefined) {
  return useQuery({
    queryKey: ["public-vehicle", vehicleId],
    queryFn: async () => {
      if (!vehicleId) return null;

      const { data, error } = await supabase
        .from("vehicles")
        .select(`
          id,
          license_plate,
          status,
          tenant_id,
          car_model:car_models(
            id,
            brand,
            model,
            category,
            daily_rate,
            weekly_rate,
            monthly_rate,
            deposit_amount,
            image_url,
            seats,
            transmission,
            fuel_type,
            features,
            year
          )
        `)
        .eq("id", vehicleId)
        .single();

      if (error) throw error;
      return data;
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
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);

      const { data, error } = await supabase
        .from("reservations")
        .select("vehicle_id, start_date, end_date")
        .not("status", "in", '("cancelled","completed")')
        .or(`and(start_date.lte.${end.toISOString()},end_date.gte.${start.toISOString()})`);

      if (error) throw error;
      return data || [];
    },
    enabled: !!startDate && !!endDate,
  });
}

// Fetch available car models for given dates (models that have at least one available vehicle)
export function useAvailableCarModels(startDate?: Date, endDate?: Date) {
  return useQuery({
    queryKey: ["available-car-models", startDate?.toISOString(), endDate?.toISOString()],
    queryFn: async () => {
      // Get all car models
      const { data: carModels, error: modelsError } = await supabase
        .from("car_models")
        .select("*")
        .order("brand", { ascending: true });

      if (modelsError) throw modelsError;
      if (!carModels) return [];

      // If no dates provided, return all models
      if (!startDate || !endDate) return carModels;

      // Normalize dates
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);

      // Get all vehicles grouped by car_model_id
      const { data: vehicles, error: vehiclesError } = await supabase
        .from("vehicles")
        .select("id, car_model_id")
        .neq("status", "maintenance");

      if (vehiclesError) throw vehiclesError;
      if (!vehicles || vehicles.length === 0) return [];

      // Get all overlapping reservations
      const { data: reservations, error: resError } = await supabase
        .from("reservations")
        .select("vehicle_id")
        .not("status", "in", '("cancelled","completed")')
        .or(`and(start_date.lte.${end.toISOString()},end_date.gte.${start.toISOString()})`);

      if (resError) throw resError;

      const reservedVehicleIds = new Set(reservations?.map(r => r.vehicle_id) || []);

      // Find which car models have at least one available vehicle
      const modelsWithAvailableVehicles = new Set<string>();
      vehicles.forEach(vehicle => {
        if (!reservedVehicleIds.has(vehicle.id)) {
          modelsWithAvailableVehicles.add(vehicle.car_model_id);
        }
      });

      // Filter car models to only those with available vehicles
      return carModels.filter(model => modelsWithAvailableVehicles.has(model.id));
    },
  });
}
