// Using Deno.serve directly for proper Content-Type handling
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Rate limiter: 30 requests per 15 min per tenant+IP
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count++;
  return entry.count > RATE_LIMIT_MAX;
}

function jsonResponse(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

function errorResponse(message: string, status = 400) {
  return jsonResponse({ success: false, error: message }, status);
}

// Sanitize string input
function sanitize(val: any, maxLen = 500): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST" && req.method !== "GET") {
    return errorResponse("Only POST and GET requests are supported", 405);
  }

  try {
    let body: any = {};
    const contentType = req.headers.get("content-type") || "";

    if (req.method === "GET") {
      // Support GET with query params
      const url = new URL(req.url);
      for (const [key, value] of url.searchParams.entries()) {
        body[key] = value;
      }
    } else if (contentType.includes("application/json")) {
      try {
        body = await req.json();
      } catch {
        return errorResponse("Invalid JSON body");
      }
    } else if (contentType.includes("application/x-www-form-urlencoded")) {
      const text = await req.text();
      const params = new URLSearchParams(text);
      for (const [key, value] of params.entries()) {
        body[key] = value;
      }
    } else {
      // Try JSON first, fall back to form-encoded
      const text = await req.text();
      try {
        body = JSON.parse(text);
      } catch {
        const params = new URLSearchParams(text);
        for (const [key, value] of params.entries()) {
          body[key] = value;
        }
      }
    }
    const action = sanitize(body.action, 30);
    const tenantSlug = sanitize(body.tenant_slug, 100);
    const tenantIdParam = sanitize(body.tenant_id, 50);

    if (!action) return errorResponse("Missing 'action' parameter");

    // Loader and embed_script don't need a tenant — they return generic JS snippets
    if (action === "loader") return handleLoader(body);
    if (action === "embed_script") return handleGetEmbedScript(body);

    if (!tenantSlug && !tenantIdParam) return errorResponse("Missing 'tenant_slug' or 'tenant_id'");

    // Rate limit by tenant + IP
    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const rateLimitKey = `${tenantSlug || tenantIdParam}:${clientIp}`;
    if (isRateLimited(rateLimitKey)) {
      return errorResponse("Too many requests. Please try again later.", 429);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Resolve tenant
    let tenantId: string;
    let tenantSubscriptionStatus: string | null = null;
    if (tenantIdParam) {
      const { data: tenant } = await supabase
        .from("tenants")
        .select("id, subscription_status")
        .eq("id", tenantIdParam)
        .maybeSingle();
      if (!tenant) return errorResponse("Tenant not found", 404);
      tenantId = tenant.id;
      tenantSubscriptionStatus = tenant.subscription_status;
    } else {
      const { data: tenant } = await supabase
        .from("tenants")
        .select("id, subscription_status")
        .eq("slug", tenantSlug)
        .maybeSingle();
      if (!tenant) return errorResponse("Tenant not found", 404);
      tenantId = tenant.id;
      tenantSubscriptionStatus = tenant.subscription_status;
    }

    // Block booking creation for expired/suspended tenants
    if (action === "create_booking" && tenantSubscriptionStatus === "suspended") {
      return errorResponse("This rental company is not currently accepting new bookings. Please contact them directly.", 403);
    }

    // Route action
    switch (action) {
      case "get_vehicles":
        return await handleGetVehicles(supabase, tenantId, body);
      case "get_vehicle":
        return await handleGetVehicle(supabase, tenantId, body);
      case "check_availability":
        return await handleCheckAvailability(supabase, tenantId, body);
      case "get_extras":
        return await handleGetExtras(supabase, tenantId);
      case "get_locations":
        return await handleGetLocations(supabase, tenantId);
      case "get_settings":
        return await handleGetSettings(supabase, tenantId);
      case "create_booking":
        return await handleCreateBooking(supabase, tenantId, body);
      case "get_booking":
        return await handleGetBooking(supabase, tenantId, body);
      case "modify_booking":
        return await handleModifyBooking(supabase, tenantId, body);
      case "cancel_booking":
        return await handleCancelBooking(supabase, tenantId, body);
      case "get_vehicles_widget":
        return await handleGetVehiclesWidget(supabase, tenantId, body);
      case "get_booking_widget":
        return await handleGetBookingWidget(supabase, tenantId, body);
      case "get_embed_script":
        return handleGetEmbedScript(body);
      case "upload_license_image":
        return await handleUploadLicenseImage(supabase, tenantId, body);
      case "widget":
        return await handleWidget(supabase, tenantId, body);
      case "loader":
        return handleLoader(body);
      default:
        return errorResponse(`Unknown action: '${action}'. Valid actions: get_vehicles, get_vehicle, check_availability, get_extras, get_locations, get_settings, create_booking, get_booking, modify_booking, cancel_booking, get_vehicles_widget, get_booking_widget, get_embed_script, upload_license_image, widget, loader`);
    }
  } catch (err: any) {
    console.error("Booking API error:", err);
    return errorResponse("An unexpected error occurred", 500);
  }
});

// ─── BUFFER UTILS ─────────────────────────────────────────────

async function getBufferConfig(supabase: any, tenantId: string) {
  const { data: bufferSetting } = await supabase
    .from("business_settings")
    .select("value")
    .eq("tenant_id", tenantId)
    .eq("key", "operational_buffer_hours")
    .maybeSingle();
  
  const bufferHours = parseFloat(bufferSetting?.value || "0") || 0;
  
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

function addHoursToDate(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

function getBufferedEndTime(reservationEnd: Date, bufferHours: number, closingTime: string | null, openingTime: string | null): Date {
  if (!bufferHours || bufferHours <= 0) return reservationEnd;
  
  const bufferedEnd = addHoursToDate(reservationEnd, bufferHours);
  
  if (closingTime) {
    const [closeH, closeM] = closingTime.split(":").map(Number);
    const closingToday = new Date(reservationEnd);
    closingToday.setHours(closeH, closeM || 0, 0, 0);
    
    if (bufferedEnd > closingToday) {
      const [openH, openM] = (openingTime || "08:00").split(":").map(Number);
      const nextDayOpening = new Date(reservationEnd);
      nextDayOpening.setDate(nextDayOpening.getDate() + 1);
      nextDayOpening.setHours(openH, openM || 0, 0, 0);
      return nextDayOpening;
    }
  }
  
  return bufferedEnd;
}

function isVehicleAvailableWithBuffer(
  vehicleId: string,
  pickupDate: string,
  returnDate: string,
  reservations: any[],
  bufferHours: number,
  closingTime: string | null,
  openingTime: string | null
): boolean {
  const proposedStart = new Date(pickupDate);
  const proposedEnd = new Date(returnDate);
  
  for (const res of reservations) {
    if (res.vehicle_id !== vehicleId) continue;
    const resStart = new Date(res.start_date);
    const resEnd = new Date(res.end_date);
    const bufferedEnd = getBufferedEndTime(resEnd, bufferHours, closingTime, openingTime);
    
    // Check overlap: proposed start < buffered end AND proposed end > res start
    if (proposedStart < bufferedEnd && proposedEnd > resStart) {
      return false;
    }
  }
  return true;
}

// ─── ACTION HANDLERS ──────────────────────────────────────────

async function handleGetVehicles(supabase: any, tenantId: string, body: any) {
  const pickupDate = body.pickup_date;
  const returnDate = body.return_date;
  const category = body.category;

  let query = supabase
    .from("car_models")
    .select("id, brand, model, category, daily_rate, weekly_discount_percentage, monthly_discount_percentage, seats, transmission, fuel_type, features, image_url, deposit_amount, year")
    .eq("tenant_id", tenantId)
    .eq("is_placeholder", false);

  if (category) {
    query = query.eq("category", category);
  }

  const { data: carModels, error } = await query;
  if (error) return errorResponse("Failed to fetch vehicles", 500);

  // If dates provided, filter out unavailable models
  if (pickupDate && returnDate) {
    const { bufferHours, closingTime, openingTime } = await getBufferConfig(supabase, tenantId);

    // Fetch wider range of reservations to account for buffer
    const fetchStart = new Date(pickupDate);
    fetchStart.setDate(fetchStart.getDate() - 2);

    const { data: reservations } = await supabase
      .from("reservations")
      .select("vehicle_id, start_date, end_date")
      .not("status", "in", '("cancelled","completed")')
      .lte("start_date", returnDate)
      .gte("end_date", fetchStart.toISOString());

    // Get all vehicles per model (exclude maintenance, hidden-from-website, and placeholders)
    const { data: allVehicles } = await supabase
      .from("vehicles")
      .select("id, car_model_id")
      .eq("tenant_id", tenantId)
      .eq("hidden_from_website", false)
      .eq("is_placeholder", false)
      .neq("status", "maintenance");

    // Calculate available count per model using buffer logic
    const modelAvailability = new Map<string, number>();
    for (const v of (allVehicles || [])) {
      if (isVehicleAvailableWithBuffer(v.id, pickupDate, returnDate, reservations || [], bufferHours, closingTime, openingTime)) {
        modelAvailability.set(v.car_model_id, (modelAvailability.get(v.car_model_id) || 0) + 1);
      }
    }

    const availableModels = (carModels || []).filter((m: any) => (modelAvailability.get(m.id) || 0) > 0).map((m: any) => ({
      ...m,
      available_count: modelAvailability.get(m.id) || 0,
    }));

    return jsonResponse({ success: true, vehicles: availableModels, total: availableModels.length });
  }

  return jsonResponse({ success: true, vehicles: carModels || [], total: (carModels || []).length });
}

async function handleGetVehicle(supabase: any, tenantId: string, body: any) {
  const vehicleId = sanitize(body.vehicle_id, 50);
  const carModelId = sanitize(body.car_model_id, 50);

  if (!vehicleId && !carModelId) return errorResponse("Missing 'vehicle_id' or 'car_model_id'");

  if (carModelId) {
    const { data, error } = await supabase
      .from("car_models")
      .select("*")
      .eq("id", carModelId)
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (error || !data) return errorResponse("Vehicle model not found", 404);

    // Get vehicles for this model
    const { data: vehicles } = await supabase
      .from("vehicles")
      .select("id, license_plate, color, status")
      .eq("car_model_id", carModelId)
      .eq("tenant_id", tenantId)
      .neq("status", "maintenance");

    return jsonResponse({ success: true, car_model: data, vehicles: vehicles || [] });
  }

  const { data, error } = await supabase
    .from("vehicles")
    .select("*, car_models(*)")
    .eq("id", vehicleId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error || !data) return errorResponse("Vehicle not found", 404);

  return jsonResponse({ success: true, vehicle: data });
}

async function handleCheckAvailability(supabase: any, tenantId: string, body: any) {
  const { vehicle_id, car_model_id, pickup_date, return_date } = body;
  if (!pickup_date || !return_date) return errorResponse("Missing 'pickup_date' and/or 'return_date'");
  if (!(vehicle_id || car_model_id)) return errorResponse("Missing 'vehicle_id' or 'car_model_id'");

  const { bufferHours, closingTime, openingTime } = await getBufferConfig(supabase, tenantId);
  const fetchStart = new Date(pickup_date);
  fetchStart.setDate(fetchStart.getDate() - 2);

  if (vehicle_id) {
    const { data: reservations } = await supabase
      .from("reservations")
      .select("id, vehicle_id, start_date, end_date")
      .eq("vehicle_id", vehicle_id)
      .not("status", "in", '("cancelled","completed")')
      .lte("start_date", return_date)
      .gte("end_date", fetchStart.toISOString());

    const available = isVehicleAvailableWithBuffer(vehicle_id, pickup_date, return_date, reservations || [], bufferHours, closingTime, openingTime);
    return jsonResponse({ success: true, available, vehicle_id });
  }

  // Check by car_model_id
  const { data: vehicles } = await supabase
    .from("vehicles")
    .select("id")
    .eq("car_model_id", car_model_id)
    .eq("tenant_id", tenantId)
    .eq("hidden_from_website", false)
    .eq("is_placeholder", false)
    .neq("status", "maintenance");

  const vehicleIds = (vehicles || []).map((v: any) => v.id);
  if (vehicleIds.length === 0) return jsonResponse({ success: true, available: false, available_count: 0, car_model_id });

  const { data: reservations } = await supabase
    .from("reservations")
    .select("vehicle_id, start_date, end_date")
    .in("vehicle_id", vehicleIds)
    .not("status", "in", '("cancelled","completed")')
    .lte("start_date", return_date)
    .gte("end_date", fetchStart.toISOString());

  const availableCount = vehicleIds.filter((id: string) => 
    isVehicleAvailableWithBuffer(id, pickup_date, return_date, reservations || [], bufferHours, closingTime, openingTime)
  ).length;

  return jsonResponse({ success: true, available: availableCount > 0, available_count: availableCount, car_model_id });
}

async function handleGetExtras(supabase: any, tenantId: string) {
  const { data, error } = await supabase
    .from("rental_extras")
    .select("id, name, description, daily_rate, flat_fee, icon, category")
    .eq("tenant_id", tenantId)
    .eq("is_active", true);

  if (error) return errorResponse("Failed to fetch extras", 500);
  return jsonResponse({ success: true, extras: data || [] });
}

async function handleGetLocations(supabase: any, tenantId: string) {
  const { data, error } = await supabase
    .from("pickup_locations")
    .select("id, name, address, city, phone, email, operating_hours, pickup_fee, dropoff_fee, latitude, longitude, requires_customer_address")
    .eq("tenant_id", tenantId)
    .eq("is_active", true);

  if (error) return errorResponse("Failed to fetch locations", 500);
  return jsonResponse({ success: true, locations: data || [] });
}

async function handleGetSettings(supabase: any, tenantId: string) {
  const { data, error } = await supabase
    .from("business_settings")
    .select("key, value")
    .eq("tenant_id", tenantId)
    .eq("is_public", true);

  if (error) return errorResponse("Failed to fetch settings", 500);

  const settings: Record<string, string> = {};
  for (const s of (data || [])) {
    settings[s.key] = s.value;
  }

  // Also get seasons
  const { data: seasons } = await supabase
    .from("seasons")
    .select("name, start_date, end_date, rate_multiplier")
    .eq("tenant_id", tenantId)
    .eq("is_active", true);

  // Also get tenant branding info
  const { data: tenantInfo } = await supabase
    .from("tenants")
    .select("name, primary_color, secondary_color, logo_url")
    .eq("id", tenantId)
    .maybeSingle();

  return jsonResponse({ success: true, settings, seasons: seasons || [], tenant: tenantInfo || {} });
}

async function handleCreateBooking(supabase: any, tenantId: string, body: any) {
  const { vehicle_id, car_model_id, pickup_date, return_date, pickup_location_id, return_location_id, customer, extras, notes } = body;

  // Validate required fields
  if (!pickup_date || !return_date) return errorResponse("Missing 'pickup_date' and/or 'return_date'");
  if (!customer) return errorResponse("Missing 'customer' object");
  if (!customer.first_name || !customer.last_name || !customer.phone) {
    return errorResponse("Customer must have first_name, last_name, and phone");
  }
  if (!customer.email) {
    return errorResponse("Customer must have an email address");
  }
  if (!customer.driver_license_number || !customer.driver_license_expiry) {
    return errorResponse("Customer must have driver_license_number and driver_license_expiry");
  }

  const startDate = new Date(pickup_date);
  const endDate = new Date(return_date);
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) return errorResponse("Invalid date format");
  if (endDate <= startDate) return errorResponse("return_date must be after pickup_date");

  // Resolve which vehicle to assign
  let assignedVehicleId = vehicle_id;
  const { bufferHours, closingTime, openingTime } = await getBufferConfig(supabase, tenantId);
  const fetchStart = new Date(pickup_date);
  fetchStart.setDate(fetchStart.getDate() - 2);

  if (!assignedVehicleId && car_model_id) {
    // Auto-assign an available vehicle from the model
    const { data: vehicles } = await supabase
      .from("vehicles")
      .select("id")
      .eq("car_model_id", car_model_id)
      .eq("tenant_id", tenantId)
      .eq("hidden_from_website", false)
      .eq("is_placeholder", false)
      .neq("status", "maintenance");

    const vehicleIds = (vehicles || []).map((v: any) => v.id);
    if (vehicleIds.length === 0) return errorResponse("No vehicles available for this model", 409);

    const { data: conflicts } = await supabase
      .from("reservations")
      .select("vehicle_id, start_date, end_date")
      .in("vehicle_id", vehicleIds)
      .not("status", "in", '("cancelled","completed")')
      .lte("start_date", return_date)
      .gte("end_date", fetchStart.toISOString());

    const available = vehicleIds.filter((id: string) => 
      isVehicleAvailableWithBuffer(id, pickup_date, return_date, conflicts || [], bufferHours, closingTime, openingTime)
    );
    if (available.length === 0) return errorResponse("No vehicles available for the selected dates", 409);
    assignedVehicleId = available[0];
  }

  if (!assignedVehicleId) return errorResponse("Missing 'vehicle_id' or 'car_model_id'");

  // Verify vehicle belongs to tenant and check availability
  const { data: vehicle } = await supabase
    .from("vehicles")
    .select("*, car_models(*)")
    .eq("id", assignedVehicleId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!vehicle) return errorResponse("Vehicle not found", 404);

  // Check availability for the specific vehicle with buffer
  const { data: conflicts } = await supabase
    .from("reservations")
    .select("id, vehicle_id, start_date, end_date")
    .eq("vehicle_id", assignedVehicleId)
    .not("status", "in", '("cancelled","completed")')
    .lte("start_date", return_date)
    .gte("end_date", fetchStart.toISOString());

  if (!isVehicleAvailableWithBuffer(assignedVehicleId, pickup_date, return_date, conflicts || [], bufferHours, closingTime, openingTime)) {
    return errorResponse("Vehicle is not available for the selected dates", 409);
  }

  const carModel = vehicle.car_models;
  const days = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));

  // Calculate daily rate with discount percentages
  let dailyRate = carModel.daily_rate || 0;

  // Apply discount percentages for longer rentals
  if (days >= 30 && carModel.monthly_discount_percentage && carModel.monthly_discount_percentage > 0) {
    dailyRate = dailyRate * (1 - carModel.monthly_discount_percentage / 100);
  } else if (days >= 7 && carModel.weekly_discount_percentage && carModel.weekly_discount_percentage > 0) {
    dailyRate = dailyRate * (1 - carModel.weekly_discount_percentage / 100);
  }

  // Apply seasonal multiplier if applicable
  const { data: seasons } = await supabase
    .from("seasons")
    .select("rate_multiplier")
    .eq("tenant_id", tenantId)
    .eq("is_active", true)
    .lte("start_date", pickup_date)
    .gte("end_date", pickup_date);

  if (seasons && seasons.length > 0) {
    const highestMultiplier = Math.max(...seasons.map((s: any) => s.rate_multiplier || 1));
    dailyRate *= highestMultiplier;
  }

  const rentalSubtotal = days * dailyRate;

  // Calculate extras
  let extrasTotal = 0;
  const extrasToCreate: any[] = [];
  if (extras && Array.isArray(extras) && extras.length > 0) {
    const { data: rentalExtras } = await supabase
      .from("rental_extras")
      .select("id, name, daily_rate, flat_fee")
      .in("id", extras)
      .eq("tenant_id", tenantId)
      .eq("is_active", true);

    for (const extra of (rentalExtras || [])) {
      const price = extra.flat_fee > 0 ? extra.flat_fee : extra.daily_rate * days;
      extrasTotal += price;
      extrasToCreate.push({
        rental_extra_id: extra.id,
        quantity: 1,
        unit_price: extra.flat_fee > 0 ? extra.flat_fee : extra.daily_rate,
        total_price: price,
      });
    }
  }

  // Location fees
  let pickupFee = 0;
  let dropoffFee = 0;
  if (pickup_location_id) {
    const { data: loc } = await supabase.from("pickup_locations").select("pickup_fee").eq("id", pickup_location_id).maybeSingle();
    pickupFee = loc?.pickup_fee || 0;
  }
  if (return_location_id) {
    const { data: loc } = await supabase.from("pickup_locations").select("dropoff_fee").eq("id", return_location_id).maybeSingle();
    dropoffFee = loc?.dropoff_fee || 0;
  }

  const locationFees = pickupFee + dropoffFee;
  const subtotal = rentalSubtotal + extrasTotal + locationFees;

  // Tax — mirror PriceSummary logic: tax applies only to rental + extras (not location fees),
  // and respects rates_include_tax (tax-inclusive pricing) setting.
  const { data: taxSettings } = await supabase
    .from("business_settings").select("key,value")
    .in("key", ["tax_rate", "rates_include_tax"]).eq("tenant_id", tenantId);
  const taxRate = parseFloat(taxSettings?.find((s: any) => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = taxSettings?.find((s: any) => s.key === "rates_include_tax")?.value === "true";

  const taxableAmount = rentalSubtotal + extrasTotal;
  let taxAmount = 0;
  let totalAmount = subtotal;
  if (taxRate > 0) {
    if (ratesIncludeTax) {
      // Tax already embedded in taxable amount; extract for reporting, total stays the same.
      taxAmount = taxableAmount - (taxableAmount / (1 + taxRate / 100));
      totalAmount = subtotal;
    } else {
      taxAmount = taxableAmount * (taxRate / 100);
      totalAmount = subtotal + taxAmount;
    }
  }

  const depositAmount = carModel.deposit_amount || 0;

  // Create or find client
  let clientId: string;
  const customerEmail = sanitize(customer.email, 255) || null; // Use null instead of empty string
  const customerPhone = sanitize(customer.phone, 30);
  
  // Try to find existing client by email first (if provided), then by phone
  let existingClient = null;
  if (customerEmail) {
    const { data: byEmail } = await supabase
      .from("clients")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("email", customerEmail)
      .maybeSingle();
    existingClient = byEmail;
  }
  if (!existingClient) {
    const { data: byPhone } = await supabase
      .from("clients")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("phone", customerPhone)
      .maybeSingle();
    existingClient = byPhone;
  }

  if (existingClient) {
    clientId = existingClient.id;
    // Update client info
    await supabase.from("clients").update({
      first_name: sanitize(customer.first_name, 100),
      last_name: sanitize(customer.last_name, 100),
      email: customerEmail,
      date_of_birth: sanitize(customer.date_of_birth, 10) || null,
      driver_license_number: sanitize(customer.driver_license_number, 50) || null,
      driver_license_expiry: sanitize(customer.driver_license_expiry, 10) || null,
      address: sanitize(customer.address, 500) || null,
      city: sanitize(customer.city, 100) || null,
      country: sanitize(customer.country, 100) || null,
    }).eq("id", clientId);
  } else {
    const { data: newClient, error: clientErr } = await supabase
      .from("clients")
      .insert({
        tenant_id: tenantId,
        first_name: sanitize(customer.first_name, 100),
        last_name: sanitize(customer.last_name, 100),
        phone: customerPhone,
        email: customerEmail,
        date_of_birth: sanitize(customer.date_of_birth, 10) || null,
        driver_license_number: sanitize(customer.driver_license_number, 50) || null,
        driver_license_expiry: sanitize(customer.driver_license_expiry, 10) || null,
        address: sanitize(customer.address, 500) || null,
        city: sanitize(customer.city, 100) || null,
        country: sanitize(customer.country, 100) || null,
        communication_preference: customer.communication_preference || "email",
      })
      .select("id")
      .single();

    if (clientErr || !newClient) {
      console.error("Client creation error:", clientErr);
      return errorResponse("Failed to create client record: " + (clientErr?.message || "unknown error"), 500);
    }
    clientId = newClient.id;
  }

  // Generate numbers (format matches admin: PREFIX-TIMESTAMP-RANDOM)
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  const reservationNumber = `RES-${ts}-${rand}`;
  const contractNumber = `CON-${ts}-${rand}`;
  const invoiceNumber = `INV-${ts}-${rand}`;

  // Create reservation
  const { data: reservation, error: resErr } = await supabase
    .from("reservations")
    .insert({
      tenant_id: tenantId,
      vehicle_id: assignedVehicleId,
      client_id: clientId,
      start_date: pickup_date,
      end_date: return_date,
      daily_rate: dailyRate,
      total_amount: totalAmount,
      deposit_amount: depositAmount,
      status: "confirmed",
      reservation_number: reservationNumber,
      notes: sanitize(notes, 1000),
      pickup_location_id: pickup_location_id || null,
      return_location_id: return_location_id || null,
      pickup_location_details: sanitize(body.pickup_location_details, 500) || null,
      communication_preference: customer.communication_preference || "email",
      has_separate_biller: !!body.has_separate_biller,
      biller_name: body.has_separate_biller ? sanitize(body.biller_name, 200) || null : null,
      biller_email: body.has_separate_biller ? sanitize(body.biller_email, 255) || null : null,
      biller_address: body.has_separate_biller ? sanitize(body.biller_address, 500) || null : null,
      source: "website",
    })
    .select("id")
    .single();

  if (resErr || !reservation) {
    console.error("Reservation creation error:", resErr);
    return errorResponse("Failed to create reservation", 500);
  }

  // Create reservation extras
  if (extrasToCreate.length > 0) {
    const extrasWithReservation = extrasToCreate.map((e) => ({
      ...e,
      reservation_id: reservation.id,
    }));
    await supabase.from("reservation_extras").insert(extrasWithReservation);
  }

  // Create contract
  await supabase.from("contracts").insert({
    tenant_id: tenantId,
    reservation_id: reservation.id,
    contract_number: contractNumber,
  });

  // Create invoice
  await supabase.from("invoices").insert({
    tenant_id: tenantId,
    reservation_id: reservation.id,
    client_id: clientId,
    invoice_number: invoiceNumber,
    invoice_type: "rental",
    subtotal,
    tax_amount: taxAmount,
    total_amount: totalAmount,
    payment_status: "pending",
  });

  // Send confirmation email (best-effort, don't fail the booking)
  try {
    await supabase.functions.invoke("send-reservation-email", {
      body: { reservationId: reservation.id },
    });
  } catch (emailErr) {
    console.error("Email sending failed (non-blocking):", emailErr);
  }

  return jsonResponse({
    success: true,
    reservation_number: reservationNumber,
    reservation_id: reservation.id,
    client_id: clientId,
    contract_number: contractNumber,
    invoice_number: invoiceNumber,
    total_amount: totalAmount,
    daily_rate: dailyRate,
    rental_days: days,
    subtotal,
    tax_amount: taxAmount,
    deposit_amount: depositAmount,
    extras_total: extrasTotal,
    status: "confirmed",
  }, 201);
}

async function handleGetBooking(supabase: any, tenantId: string, body: any) {
  const resNumber = sanitize(body.reservation_number, 30);
  const email = sanitize(body.email, 255);

  if (!resNumber || !email) return errorResponse("Missing 'reservation_number' and/or 'email'");

  const { data: reservation } = await supabase
    .from("reservations")
    .select(`
      id, reservation_number, status, start_date, end_date, daily_rate, total_amount, deposit_amount, notes,
      clients(first_name, last_name, email, phone),
      vehicles(license_plate, color, car_models(brand, model, image_url)),
      pickup_locations:pickup_location_id(name, address),
      return_locations:return_location_id(name, address),
      reservation_extras(quantity, unit_price, total_price, rental_extras(name))
    `)
    .eq("reservation_number", resNumber)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!reservation) return errorResponse("Reservation not found or email does not match", 404);

  // Verify email
  if (!reservation.clients?.email || reservation.clients.email.toLowerCase() !== email.toLowerCase()) {
    return errorResponse("Reservation not found or email does not match", 404);
  }

  return jsonResponse({ success: true, reservation });
}

async function handleModifyBooking(supabase: any, tenantId: string, body: any) {
  const resNumber = sanitize(body.reservation_number, 30);
  const email = sanitize(body.email, 255);
  const newPickupDate = body.new_pickup_date;
  const newReturnDate = body.new_return_date;

  if (!resNumber || !email) return errorResponse("Missing 'reservation_number' and/or 'email'");
  if (!newPickupDate || !newReturnDate) return errorResponse("Missing 'new_pickup_date' and/or 'new_return_date'");

  // Look up reservation
  const { data: reservation } = await supabase
    .from("reservations")
    .select("*, clients(email), reservation_extras(total_price)")
    .eq("reservation_number", resNumber)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!reservation || !reservation.clients?.email || reservation.clients.email.toLowerCase() !== email.toLowerCase()) {
    return errorResponse("Reservation not found or email does not match", 404);
  }

  if (["cancelled", "completed", "active"].includes(reservation.status)) {
    return errorResponse(`Reservation is ${reservation.status} and cannot be modified`);
  }

  // Cutoff check
  const { data: cutoffSetting } = await supabase
    .from("business_settings").select("value")
    .eq("key", "modification_cutoff_hours").eq("tenant_id", tenantId).maybeSingle();
  const cutoffHours = parseInt(cutoffSetting?.value || "24", 10);
  const hoursUntilPickup = (new Date(reservation.start_date).getTime() - Date.now()) / (1000 * 60 * 60);
  if (hoursUntilPickup <= cutoffHours) {
    return errorResponse(`Modifications not allowed within ${cutoffHours} hours of pickup`);
  }

  // Validate new dates
  const newStart = new Date(newPickupDate);
  const newEnd = new Date(newReturnDate);
  if (isNaN(newStart.getTime()) || isNaN(newEnd.getTime()) || newEnd <= newStart) {
    return errorResponse("Invalid date range");
  }

  // Check availability
  const { data: conflicts } = await supabase
    .from("reservations")
    .select("id")
    .eq("vehicle_id", reservation.vehicle_id)
    .neq("id", reservation.id)
    .not("status", "in", '("cancelled","completed")')
    .lte("start_date", newReturnDate)
    .gte("end_date", newPickupDate);

  if (conflicts && conflicts.length > 0) return errorResponse("Vehicle is not available for the selected dates", 409);

  // Recalculate
  const newDays = Math.max(1, Math.ceil((newEnd.getTime() - newStart.getTime()) / (1000 * 60 * 60 * 24)));
  const extrasTotal = (reservation.reservation_extras || []).reduce((s: number, e: any) => s + (e.total_price || 0), 0);
  const newSubtotal = newDays * reservation.daily_rate + extrasTotal;

  const { data: taxSettings } = await supabase
    .from("business_settings").select("key,value")
    .in("key", ["tax_rate", "rates_include_tax"]).eq("tenant_id", tenantId);
  const taxRate = parseFloat(taxSettings?.find((s: any) => s.key === "tax_rate")?.value || "0");
  const ratesIncludeTax = taxSettings?.find((s: any) => s.key === "rates_include_tax")?.value === "true";
  let taxAmount = 0;
  let newTotal = newSubtotal;
  if (taxRate > 0) {
    if (ratesIncludeTax) {
      taxAmount = newSubtotal - (newSubtotal / (1 + taxRate / 100));
      newTotal = newSubtotal;
    } else {
      taxAmount = newSubtotal * (taxRate / 100);
      newTotal = newSubtotal + taxAmount;
    }
  }

  // Update reservation
  await supabase.from("reservations").update({
    start_date: newPickupDate,
    end_date: newReturnDate,
    total_amount: newTotal,
  }).eq("id", reservation.id);

  // Update invoice
  const { data: invoice } = await supabase.from("invoices").select("id").eq("reservation_id", reservation.id).maybeSingle();
  if (invoice) {
    await supabase.from("invoices").update({ subtotal: newSubtotal, tax_amount: taxAmount, total_amount: newTotal }).eq("id", invoice.id);
  }

  return jsonResponse({
    success: true,
    message: "Reservation updated successfully",
    new_total: newTotal,
    new_days: newDays,
    rental_days: newDays,
  });
}

async function handleCancelBooking(supabase: any, tenantId: string, body: any) {
  const resNumber = sanitize(body.reservation_number, 30);
  const email = sanitize(body.email, 255);

  if (!resNumber || !email) return errorResponse("Missing 'reservation_number' and/or 'email'");

  const { data: reservation } = await supabase
    .from("reservations")
    .select("*, clients(email)")
    .eq("reservation_number", resNumber)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!reservation || !reservation.clients?.email || reservation.clients.email.toLowerCase() !== email.toLowerCase()) {
    return errorResponse("Reservation not found or email does not match", 404);
  }

  if (["cancelled", "completed", "active"].includes(reservation.status)) {
    return errorResponse(`Reservation is ${reservation.status} and cannot be cancelled`);
  }

  // Cutoff check
  const { data: cutoffSetting } = await supabase
    .from("business_settings").select("value")
    .eq("key", "modification_cutoff_hours").eq("tenant_id", tenantId).maybeSingle();
  const cutoffHours = parseInt(cutoffSetting?.value || "24", 10);
  const hoursUntilPickup = (new Date(reservation.start_date).getTime() - Date.now()) / (1000 * 60 * 60);
  if (hoursUntilPickup <= cutoffHours) {
    return errorResponse(`Cancellation not allowed within ${cutoffHours} hours of pickup`);
  }

  await supabase.from("reservations").update({ status: "cancelled" }).eq("id", reservation.id);

  return jsonResponse({ success: true, message: "Reservation cancelled successfully" });
}

// ─── UPLOAD LICENSE IMAGE ──────────────────────────────────────────
async function handleUploadLicenseImage(supabase: any, tenantId: string, body: any) {
  const clientId = sanitize(body.client_id, 50);
  const imageData = body.image_data; // base64 string
  const fileName = sanitize(body.file_name || "license.jpg", 100);

  if (!clientId) return errorResponse("Missing 'client_id'");
  if (!imageData || typeof imageData !== "string") return errorResponse("Missing 'image_data' (base64)");

  // Verify client belongs to tenant
  const { data: client } = await supabase.from("clients").select("id").eq("id", clientId).eq("tenant_id", tenantId).maybeSingle();
  if (!client) return errorResponse("Client not found", 404);

  // Decode base64
  const base64Clean = imageData.replace(/^data:image\/[a-z]+;base64,/, "");
  let bytes: Uint8Array;
  try {
    const binary = atob(base64Clean);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  } catch {
    return errorResponse("Invalid base64 image data");
  }

  if (bytes.length > 10 * 1024 * 1024) return errorResponse("Image too large (max 10MB)");

  const ext = fileName.split(".").pop() || "jpg";
  const path = `${tenantId}/${clientId}/license_${Date.now()}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from("driver-license-images")
    .upload(path, bytes, { contentType: `image/${ext === "png" ? "png" : "jpeg"}`, upsert: true });

  if (uploadErr) {
    console.error("License upload error:", uploadErr);
    return errorResponse("Failed to upload image", 500);
  }

  // Store file path instead of public URL - bucket is private
  await supabase.from("clients").update({ driver_license_image_url: path }).eq("id", clientId);

  return jsonResponse({ success: true, url: path });
}

// ─── HTML WIDGET ──────────────────────────────────────────────

function escapeHtml(str: string): string {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

async function handleGetVehiclesWidget(supabase: any, tenantId: string, body: any) {
  const pickupDate = body.pickup_date;
  const returnDate = body.return_date;
  const category = body.category;
  const bookingUrl = sanitize(body.booking_url, 500);

  let query = supabase
    .from("car_models")
    .select("id, brand, model, category, daily_rate, weekly_discount_percentage, monthly_discount_percentage, seats, transmission, fuel_type, features, image_url, deposit_amount, year")
    .eq("tenant_id", tenantId)
    .eq("is_placeholder", false);

  if (category) query = query.eq("category", category);

  const { data: carModels, error } = await query;
  if (error) return errorResponse("Failed to fetch vehicles", 500);

  let vehicles = carModels || [];

  if (pickupDate && returnDate) {
    const { data: reservations } = await supabase
      .from("reservations")
      .select("vehicle_id, vehicles!inner(car_model_id)")
      .eq("vehicles.tenant_id", tenantId)
      .not("status", "in", '("cancelled","completed")')
      .lte("start_date", returnDate)
      .gte("end_date", pickupDate);

    const { data: allVehicles } = await supabase
      .from("vehicles")
      .select("id, car_model_id")
      .eq("tenant_id", tenantId)
      .eq("hidden_from_website", false)
      .eq("is_placeholder", false)
      .neq("status", "maintenance");

    const bookedVehicleIds = new Set((reservations || []).map((r: any) => r.vehicle_id));
    const availableModelIds = new Set<string>();
    for (const v of (allVehicles || [])) {
      if (!bookedVehicleIds.has(v.id)) availableModelIds.add(v.car_model_id);
    }
    vehicles = vehicles.filter((m: any) => availableModelIds.has(m.id));
  }

  const { data: tenant } = await supabase
    .from("tenants")
    .select("name, primary_color, logo_url")
    .eq("id", tenantId)
    .maybeSingle();

  const { data: currSettings } = await supabase
    .from("business_settings")
    .select("key,value")
    .in("key", ["currency_symbol", "currency"])
    .eq("tenant_id", tenantId)
    .eq("is_public", true);
  const _currMap1: Record<string,string> = {EUR:"€",USD:"$",GBP:"£",XCG:"cg",ANG:"ƒ",AWG:"ƒ"};
  const _symbol1 = (currSettings || []).find((s: any) => s.key === "currency_symbol")?.value;
  const _code1 = (currSettings || []).find((s: any) => s.key === "currency")?.value || "EUR";
  const currency = _symbol1 || _currMap1[_code1] || _code1 + " ";
  const primaryColor = tenant?.primary_color || "#3B82F6";

  const vehicleCards = vehicles.map((v: any) => {
    const features = (v.features || []).slice(0, 4);
    const imgSrc = v.image_url || "https://placehold.co/400x250/e2e8f0/64748b?text=No+Image";
    const bookBtn = bookingUrl
      ? `<a href="${escapeHtml(bookingUrl)}?car_model_id=${v.id}" target="_top" class="book-btn">Book Now</a>`
      : "";
    return `
      <div class="vehicle-card">
        <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(v.brand + " " + v.model)}" class="vehicle-img" loading="lazy" />
        <div class="vehicle-info">
          <h3 class="vehicle-name">${escapeHtml(v.brand)} ${escapeHtml(v.model)}${v.year ? ` <span class="vehicle-year">(${v.year})</span>` : ""}</h3>
          <div class="vehicle-specs">
            ${v.seats ? `<span class="spec">👤 ${v.seats} seats</span>` : ""}
            ${v.transmission ? `<span class="spec">⚙️ ${escapeHtml(v.transmission)}</span>` : ""}
            ${v.fuel_type ? `<span class="spec">⛽ ${escapeHtml(v.fuel_type)}</span>` : ""}
            ${v.category ? `<span class="spec">🏷️ ${escapeHtml(v.category)}</span>` : ""}
          </div>
          ${features.length > 0 ? `<div class="vehicle-features">${features.map((f: string) => `<span class="feature">${escapeHtml(f)}</span>`).join("")}</div>` : ""}
          <div class="vehicle-price">
            <span class="price">${escapeHtml(currency)}${Number(v.daily_rate).toFixed(2)}</span>
            <span class="per-day">/ day</span>
          </div>
          ${v.deposit_amount ? `<div class="deposit">Deposit: ${escapeHtml(currency)}${Number(v.deposit_amount).toFixed(2)}</div>` : ""}
          ${bookBtn}
        </div>
      </div>`;
  }).join("");

  const noVehicles = vehicles.length === 0
    ? `<div class="no-vehicles">No vehicles available${pickupDate && returnDate ? " for the selected dates" : ""}.</div>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Our Fleet</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:transparent;color:#1e293b}
.fleet-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:24px;padding:16px 0}
.vehicle-card{background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.1),0 1px 2px rgba(0,0,0,.06);transition:box-shadow .2s,transform .2s}
.vehicle-card:hover{box-shadow:0 10px 25px rgba(0,0,0,.1);transform:translateY(-2px)}
.vehicle-img{width:100%;height:200px;object-fit:cover;background:#f1f5f9}
.vehicle-info{padding:16px}
.vehicle-name{font-size:1.2rem;font-weight:700;margin-bottom:8px}
.vehicle-year{font-weight:400;color:#64748b;font-size:.9rem}
.vehicle-specs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
.spec{font-size:.85rem;color:#475569;background:#f1f5f9;padding:3px 8px;border-radius:6px}
.vehicle-features{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.feature{font-size:.78rem;color:#334155;background:#e0f2fe;padding:2px 8px;border-radius:20px}
.vehicle-price{display:flex;align-items:baseline;gap:4px;margin-bottom:4px}
.price{font-size:1.4rem;font-weight:800;color:${primaryColor}}
.per-day{font-size:.9rem;color:#64748b}
.deposit{font-size:.8rem;color:#94a3b8;margin-bottom:12px}
.book-btn{display:block;text-align:center;background:${primaryColor};color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600;font-size:.95rem;transition:opacity .2s}
.book-btn:hover{opacity:.9}
.no-vehicles{text-align:center;padding:40px;color:#64748b;font-size:1.1rem}
@media(max-width:640px){.fleet-grid{grid-template-columns:1fr;gap:16px}}
</style>
</head>
<body>
<div class="fleet-grid">
${vehicleCards}
${noVehicles}
</div>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: { 
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      ...corsHeaders,
    },
  });
}

async function handleGetBookingWidget(supabase: any, tenantId: string, body: any) {
  // Fetch tenant branding
  const { data: tenant } = await supabase
    .from("tenants")
    .select("name, primary_color, logo_url, slug")
    .eq("id", tenantId)
    .maybeSingle();

  const { data: currSettings } = await supabase
    .from("business_settings")
    .select("key,value")
    .in("key", ["currency_symbol", "currency"])
    .eq("tenant_id", tenantId)
    .eq("is_public", true);
  const _currMap: Record<string,string> = {EUR:"€",USD:"$",GBP:"£",XCG:"cg",ANG:"ƒ",AWG:"ƒ"};
  const _symbol = (currSettings || []).find((s: any) => s.key === "currency_symbol")?.value;
  const _code = (currSettings || []).find((s: any) => s.key === "currency")?.value || "EUR";
  const currency = _symbol || _currMap[_code] || _code + " ";
  const primaryColor = tenant?.primary_color || "#3B82F6";
  // Compute contrast text color for primary
  const pHex = primaryColor.replace("#", "");
  const pR = parseInt(pHex.length === 3 ? pHex[0]+pHex[0] : pHex.substring(0,2), 16);
  const pG = parseInt(pHex.length === 3 ? pHex[1]+pHex[1] : pHex.substring(2,4), 16);
  const pB = parseInt(pHex.length === 3 ? pHex[2]+pHex[2] : pHex.substring(4,6), 16);
  const pLum = (0.299 * pR + 0.587 * pG + 0.114 * pB) / 255;
  const primaryBtnColor = pLum > 0.55 ? "#1e293b" : "#ffffff";
  const tenantName = tenant?.name || "";
  const tenantSlug = tenant?.slug || "";
  const logoUrl = tenant?.logo_url || "";
  const apiBase = Deno.env.get("SUPABASE_URL") + "/functions/v1/booking-api";
  const lang = sanitize(body.lang || "en", 5);
  const prefillCarModelId = sanitize(body.prefill_car_model_id || "", 50);
  const prefillPickupDate = sanitize(body.prefill_pickup_date || "", 20);
  const prefillReturnDate = sanitize(body.prefill_return_date || "", 20);
  const prefillPickupTime = sanitize(body.prefill_pickup_time || "", 10);
  const prefillReturnTime = sanitize(body.prefill_return_time || "", 10);
  const prefillPickupLocationId = sanitize(body.prefill_pickup_location_id || "", 50);

  const html = `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Book a Car - ${escapeHtml(tenantName)}</title>
<style>
:root{--primary:${primaryColor};--primary-hover:color-mix(in srgb,${primaryColor} 85%,#000);--bg:#fff;--bg2:#f8fafc;--border:#e2e8f0;--text:#1e293b;--text2:#64748b;--text3:#94a3b8;--radius:10px;--shadow:0 1px 3px rgba(0,0,0,.08)}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.5}
.widget{max-width:960px;margin:0 auto;padding:16px}
.logo{height:40px;margin-bottom:8px}
h1{font-size:1.4rem;font-weight:700;margin-bottom:4px}
.subtitle{color:var(--text2);font-size:.9rem;margin-bottom:20px}

/* Steps indicator */
.steps{display:flex;gap:4px;margin-bottom:24px}
.step-dot{flex:1;height:4px;border-radius:2px;background:var(--border);transition:background .3s}
.step-dot.active{background:var(--primary)}
.step-dot.done{background:var(--primary);opacity:.5}

/* Forms */
.form-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}
@media(max-width:500px){.form-row{grid-template-columns:1fr}}
label{display:block;font-size:.85rem;font-weight:600;margin-bottom:4px;color:var(--text)}
input,select,textarea{width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:var(--radius);font-size:.95rem;color:var(--text);background:var(--bg);transition:border-color .2s}
input:focus,select:focus{outline:none;border-color:var(--primary)}
.field{margin-bottom:12px}

/* Buttons */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:12px 24px;border:none;border-radius:var(--radius);font-size:.95rem;font-weight:600;cursor:pointer;transition:all .2s}
.btn-primary{background:var(--primary);color:${primaryBtnColor}}
.btn-primary:hover{background:var(--primary-hover)}
.btn-primary:disabled{opacity:.5;cursor:not-allowed}
.btn-outline{background:transparent;border:1px solid var(--border);color:var(--text)}
.btn-outline:hover{background:var(--bg2)}
.actions{display:flex;justify-content:space-between;margin-top:20px;gap:12px}

/* Vehicle grid */
.vehicle-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;margin-bottom:16px}
.v-card{background:var(--bg);border:2px solid var(--border);border-radius:var(--radius);overflow:hidden;cursor:pointer;transition:all .2s}
.v-card:hover{border-color:var(--primary);box-shadow:var(--shadow)}
.v-card.selected{border-color:var(--primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--primary) 20%,transparent)}
.v-card img{width:100%;height:170px;object-fit:cover;background:var(--bg2)}
.v-card-body{padding:12px}
.v-card h3{font-size:1.05rem;margin-bottom:4px}
.v-card .specs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.v-card .spec{font-size:.78rem;color:var(--text2);background:var(--bg2);padding:2px 7px;border-radius:5px}
.v-card .v-price{font-size:1.2rem;font-weight:800;color:var(--primary)}
.v-card .v-price span{font-size:.85rem;font-weight:400;color:var(--text2)}

/* Extras */
.extra-item{display:flex;align-items:center;gap:12px;padding:12px;border:1px solid var(--border);border-radius:var(--radius);margin-bottom:8px;cursor:pointer;transition:all .2s}
.extra-item:hover{border-color:var(--primary)}
.extra-item.selected{border-color:var(--primary);background:color-mix(in srgb,var(--primary) 5%,transparent)}
.extra-check{width:20px;height:20px;border:2px solid var(--border);border-radius:4px;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:all .2s}
.extra-item.selected .extra-check{background:var(--primary);border-color:var(--primary);color:${primaryBtnColor}}
.extra-info{flex:1}
.extra-name{font-weight:600;font-size:.95rem}
.extra-desc{font-size:.8rem;color:var(--text2)}
.extra-price{font-weight:700;color:var(--primary);white-space:nowrap}

/* Summary */
.summary-card{background:var(--bg2);border-radius:var(--radius);padding:16px;margin-bottom:16px}
.summary-row{display:flex;justify-content:space-between;margin-bottom:6px;font-size:.9rem}
.summary-row.total{font-weight:700;font-size:1.1rem;border-top:1px solid var(--border);padding-top:8px;margin-top:8px}

/* Confirmation */
.confirm-box{text-align:center;padding:32px 16px}
.confirm-icon{font-size:3rem;margin-bottom:12px}
.confirm-box h2{font-size:1.3rem;margin-bottom:8px}
.confirm-box .ref{font-size:1.1rem;font-weight:700;color:var(--primary);margin:8px 0}
.confirm-box p{color:var(--text2);font-size:.9rem}

/* Loading */
.loading{text-align:center;padding:40px;color:var(--text2)}
.spinner{display:inline-block;width:24px;height:24px;border:3px solid var(--border);border-top-color:var(--primary);border-radius:50%;animation:spin .6s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.error-msg{color:#dc2626;background:#fef2f2;padding:10px 14px;border-radius:var(--radius);font-size:.9rem;margin-bottom:12px}
.hidden{display:none!important}
</style>
</head>
<body>
<div class="widget" id="app">
  ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(tenantName)}" class="logo" />` : ""}
  <h1>Book a Car</h1>
  <p class="subtitle">${escapeHtml(tenantName)}</p>

  <div class="steps">
    <div class="step-dot active" data-step="0"></div>
    <div class="step-dot" data-step="1"></div>
    <div class="step-dot" data-step="2"></div>
    <div class="step-dot" data-step="3"></div>
    <div class="step-dot" data-step="4"></div>
  </div>

  <div id="error" class="error-msg hidden"></div>

  <!-- Step 0: Dates & Location -->
  <div id="step-0" class="step-panel">
    <h2 style="font-size:1.1rem;margin-bottom:16px">When do you need a car?</h2>
    <div class="form-row">
      <div class="field"><label>Pickup Date</label><input type="date" id="pickup_date" required /></div>
      <div class="field"><label>Pickup Time</label>
        <select id="pickup_time"></select>
      </div>
    </div>
    <div class="form-row">
      <div class="field"><label>Return Date</label><input type="date" id="return_date" required /></div>
      <div class="field"><label>Return Time</label>
        <select id="return_time"></select>
      </div>
    </div>
    <div class="field"><label>Pickup Location</label><select id="pickup_location"><option value="">Loading...</option></select></div>
    <div class="field hidden" id="return_location_field"><label>Return Location (if different)</label><select id="return_location"><option value="">Same as pickup</option></select></div>
    <div class="field hidden" id="pickup_details_field"><label>Pickup Address / Hotel</label><input type="text" id="pickup_details" placeholder="e.g. Hotel Marriott, Room 205" /></div>
    <div class="actions"><div></div><button class="btn btn-primary" onclick="goToStep(1)">Choose a Vehicle →</button></div>
  </div>

  <!-- Step 1: Choose Vehicle -->
  <div id="step-1" class="step-panel hidden">
    <h2 style="font-size:1.1rem;margin-bottom:16px">Choose your vehicle</h2>
    <div id="vehicles-loading" class="loading"><div class="spinner"></div><p>Loading available vehicles...</p></div>
    <div id="vehicles-grid" class="vehicle-grid hidden"></div>
    <div id="no-vehicles" class="loading hidden">No vehicles available for the selected dates.</div>
    <div class="actions"><button class="btn btn-outline" onclick="goToStep(0)">← Back</button><button class="btn btn-primary" id="btn-to-extras" onclick="goToStep(2)" disabled>Choose Extras →</button></div>
  </div>

  <!-- Step 2: Extras -->
  <div id="step-2" class="step-panel hidden">
    <h2 style="font-size:1.1rem;margin-bottom:16px">Optional extras</h2>
    <div id="extras-list"></div>
    <div id="no-extras" class="hidden" style="color:var(--text2);padding:16px;text-align:center">No extras available.</div>
    <div class="actions"><button class="btn btn-outline" onclick="goToStep(1)">← Back</button><button class="btn btn-primary" onclick="goToStep(3)">Your Details →</button></div>
  </div>

  <!-- Step 3: Customer info -->
  <div id="step-3" class="step-panel hidden">
    <h2 style="font-size:1.1rem;margin-bottom:16px">Your details</h2>
    <div class="form-row">
      <div class="field"><label>First Name *</label><input type="text" id="c_first_name" required /></div>
      <div class="field"><label>Last Name *</label><input type="text" id="c_last_name" required /></div>
    </div>
    <div class="form-row">
      <div class="field"><label>Email *</label><input type="email" id="c_email" required /></div>
      <div class="field"><label>Phone *</label><input type="tel" id="c_phone" required /></div>
    </div>
    <div class="form-row">
      <div class="field"><label>Country</label><input type="text" id="c_country" /></div>
      <div class="field"><label>City</label><input type="text" id="c_city" /></div>
    </div>
    <div class="form-row">
      <div class="field"><label>Driver License Number *</label><input type="text" id="c_license" required /></div>
      <div class="field"><label>License Expiry Date *</label><input type="date" id="c_license_expiry" required /></div>
    </div>
    <div class="field">
      <label>Driver License Photo</label>
      <div id="license_upload_area" style="margin-top:4px">
        <label id="license_upload_label" style="display:flex;align-items:center;gap:8px;padding:14px;border:2px dashed var(--border);border-radius:var(--radius);cursor:pointer;color:var(--text2);font-size:.9rem;transition:border-color .2s;font-weight:400">
          📷 Upload a photo of your driver license
          <input type="file" accept="image/*" id="c_license_image" style="display:none" />
        </label>
        <div id="license_preview" style="display:none;margin-top:8px;position:relative">
          <img id="license_preview_img" style="height:120px;border-radius:8px;border:1px solid var(--border);object-fit:cover" />
          <button type="button" id="license_remove_btn" style="position:absolute;top:-8px;right:-8px;width:24px;height:24px;border-radius:50%;background:#dc2626;color:#fff;border:none;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center">✕</button>
        </div>
      </div>
    </div>
    <div class="field"><label>Address</label><input type="text" id="c_address" /></div>
    <div class="field"><label>Notes</label><textarea id="c_notes" rows="2" placeholder="Any special requests..."></textarea></div>
    <div class="field hidden" id="biller_section">
      <div style="margin-top:12px;padding:14px;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg2)">
        <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:400;font-size:.9rem;margin-bottom:12px">
          <input type="checkbox" id="c_separate_biller" style="width:18px;height:18px;accent-color:var(--primary);cursor:pointer" />
          <span>Bill to a different person / company</span>
        </label>
        <div id="biller_fields" class="hidden">
          <div class="form-row">
            <div class="field"><label>Biller Name</label><input type="text" id="c_biller_name" placeholder="Company or person name" /></div>
            <div class="field"><label>Biller Email</label><input type="email" id="c_biller_email" placeholder="billing@example.com" /></div>
          </div>
          <div class="field"><label>Biller Address</label><input type="text" id="c_biller_address" placeholder="Billing address" /></div>
        </div>
      </div>
    </div>
    <div style="margin-top:16px;padding:14px;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg2)">
      <label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;font-weight:400;font-size:.9rem;line-height:1.4">
        <input type="checkbox" id="c_terms" style="margin-top:3px;width:18px;height:18px;accent-color:var(--primary);flex-shrink:0;cursor:pointer" />
        <span>I agree to the <a href="#" style="color:var(--primary);text-decoration:underline" onclick="event.preventDefault()">Terms and Conditions</a> and confirm that the information provided is correct. *</span>
      </label>
    </div>
    <div class="actions"><button class="btn btn-outline" onclick="goToStep(2)">← Back</button><button class="btn btn-primary" onclick="goToStep(4)">Review Booking →</button></div>
  </div>

  <!-- Step 4: Summary & confirm -->
  <div id="step-4" class="step-panel hidden">
    <h2 style="font-size:1.1rem;margin-bottom:16px">Review your booking</h2>
    <div class="summary-card" id="summary"></div>
    <div id="booking-error" class="error-msg hidden"></div>
    <div class="actions"><button class="btn btn-outline" onclick="goToStep(3)">← Back</button><button class="btn btn-primary" id="btn-confirm" onclick="confirmBooking()">Confirm Booking ✓</button></div>
  </div>

  <!-- Step 5: Confirmation -->
  <div id="step-5" class="step-panel hidden">
    <div class="confirm-box">
      <div class="confirm-icon">✅</div>
      <h2>Booking Confirmed!</h2>
      <div class="ref" id="confirm-ref"></div>
      <p id="confirm-details"></p>
      <p style="margin-top:12px;font-size:.85rem;color:var(--text3)">A confirmation has been sent to your email.</p>
    </div>
  </div>
</div>

<script>
const API = "${apiBase}";
const TENANT_SLUG = "${escapeHtml(tenantSlug)}";
const CURRENCY = "${escapeHtml(currency)}";
const PREFILL_CAR = "${escapeHtml(prefillCarModelId)}";
const PREFILL_PD = "${escapeHtml(prefillPickupDate)}";
const PREFILL_RD = "${escapeHtml(prefillReturnDate)}";
const PREFILL_PT = "${escapeHtml(prefillPickupTime)}";
const PREFILL_RT = "${escapeHtml(prefillReturnTime)}";
const PREFILL_LOC = "${escapeHtml(prefillPickupLocationId)}";
let currentStep = 0;
let locations = [];
let vehicles = [];
let extras = [];
let selectedVehicle = null;
let selectedExtras = new Set();

// Initialize time selects
function initTimes() {
  const opts = [];
  for (let h = 0; h < 24; h++) {
    for (const m of ['00','30']) {
      const t = String(h).padStart(2,'0') + ':' + m;
      opts.push('<option value="'+t+'"'+(t==='09:00'?' selected':'')+'>'+t+'</option>');
    }
  }
  document.getElementById('pickup_time').innerHTML = opts.join('');
  const retOpts = opts.map(o => o.replace('selected', '')).map(o => o.includes('18:00') ? o.replace('>', ' selected>') : o);
  document.getElementById('return_time').innerHTML = retOpts.join('');
}

// Set min dates
function initDates() {
  const today = new Date().toISOString().split('T')[0];
  const pd = document.getElementById('pickup_date');
  const rd = document.getElementById('return_date');
  const licExp = document.getElementById('c_license_expiry');
  pd.min = today;
  rd.min = today;
  if (licExp) licExp.min = today;
  // Default: tomorrow pickup, +3 days return
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const ret = new Date(); ret.setDate(ret.getDate() + 4);
  pd.value = tomorrow.toISOString().split('T')[0];
  rd.value = ret.toISOString().split('T')[0];
  pd.addEventListener('change', () => { if (rd.value < pd.value) rd.value = pd.value; rd.min = pd.value; });
}

function initBillerToggle() {
  const cb = document.getElementById('c_separate_biller');
  const fields = document.getElementById('biller_fields');
  if (!cb || !fields) return;
  cb.addEventListener('change', () => { fields.classList.toggle('hidden', !cb.checked); });
}

// License image upload handler
var licenseImageData = null;
var licenseFileName = null;
function initLicenseUpload() {
  const input = document.getElementById('c_license_image');
  const preview = document.getElementById('license_preview');
  const previewImg = document.getElementById('license_preview_img');
  const uploadLabel = document.getElementById('license_upload_label');
  const removeBtn = document.getElementById('license_remove_btn');
  if (!input) return;
  input.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { alert('Image too large (max 10MB)'); return; }
    licenseFileName = file.name;
    const reader = new FileReader();
    reader.onload = function(ev) {
      licenseImageData = ev.target.result;
      previewImg.src = licenseImageData;
      preview.style.display = 'inline-block';
      uploadLabel.style.display = 'none';
    };
    reader.readAsDataURL(file);
  });
  removeBtn.addEventListener('click', function() {
    licenseImageData = null;
    licenseFileName = null;
    input.value = '';
    preview.style.display = 'none';
    uploadLabel.style.display = 'flex';
  });
}

// Fetch locations
async function loadLocations() {
  try {
    const res = await fetch(API, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({action:'get_locations',tenant_slug:TENANT_SLUG})});
    const data = await res.json();
    locations = data.locations || [];
    const sel = document.getElementById('pickup_location');
    const retSel = document.getElementById('return_location');
    if (locations.length === 0) {
      sel.innerHTML = '<option value="">No locations configured</option>';
      return;
    }
    sel.innerHTML = locations.map(l => '<option value="'+l.id+'" data-addr="'+(l.requires_customer_address||false)+'">'+esc(l.name+(l.city?' - '+l.city:''))+(l.pickup_fee>0?' (+'+CURRENCY+Number(l.pickup_fee).toFixed(2)+')':'')+'</option>').join('');
    retSel.innerHTML = '<option value="">Same as pickup</option>' + locations.map(l => '<option value="'+l.id+'">'+esc(l.name+(l.city?' - '+l.city:''))+(l.dropoff_fee>0?' (+'+CURRENCY+Number(l.dropoff_fee).toFixed(2)+')':'')+'</option>').join('');
    document.getElementById('return_location_field').classList.remove('hidden');
    sel.addEventListener('change', checkPickupDetails);
    checkPickupDetails();
  } catch(e) { console.error('Failed to load locations', e); }
}

function checkPickupDetails() {
  const sel = document.getElementById('pickup_location');
  const opt = sel.options[sel.selectedIndex];
  const needs = opt?.dataset?.addr === 'true';
  document.getElementById('pickup_details_field').classList.toggle('hidden', !needs);
}

// Fetch vehicles
async function loadVehicles() {
  const pd = document.getElementById('pickup_date').value;
  const rd = document.getElementById('return_date').value;
  const pt = document.getElementById('pickup_time').value;
  const rt = document.getElementById('return_time').value;

  document.getElementById('vehicles-loading').classList.remove('hidden');
  document.getElementById('vehicles-grid').classList.add('hidden');
  document.getElementById('no-vehicles').classList.add('hidden');
  selectedVehicle = null;
  document.getElementById('btn-to-extras').disabled = true;

  try {
    const res = await fetch(API, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_vehicles',tenant_slug:TENANT_SLUG,pickup_date:pd+'T'+pt+':00',return_date:rd+'T'+rt+':00'})});
    const data = await res.json();
    vehicles = data.vehicles || [];

    document.getElementById('vehicles-loading').classList.add('hidden');
    if (vehicles.length === 0) {
      document.getElementById('no-vehicles').classList.remove('hidden');
      return;
    }

    const grid = document.getElementById('vehicles-grid');
    grid.innerHTML = vehicles.map(v => {
      const img = v.image_url || 'https://placehold.co/400x250/e2e8f0/64748b?text=No+Image';
      return '<div class="v-card" data-id="'+v.id+'" onclick="selectVehicle(this,\\''+v.id+'\\')">' +
        '<img src="'+esc(img)+'" alt="'+esc(v.brand+' '+v.model)+'" loading="lazy" />' +
        '<div class="v-card-body"><h3>'+esc(v.brand)+' '+esc(v.model)+(v.year?' <span style="color:var(--text2);font-weight:400;font-size:.85rem">('+v.year+')</span>':'')+'</h3>' +
        '<div class="specs">'+(v.seats?'<span class="spec">👤 '+v.seats+'</span>':'')+(v.transmission?'<span class="spec">⚙️ '+esc(v.transmission)+'</span>':'')+(v.fuel_type?'<span class="spec">⛽ '+esc(v.fuel_type)+'</span>':'')+(v.category?'<span class="spec">🏷️ '+esc(v.category)+'</span>':'')+'</div>' +
        '<div class="v-price">'+CURRENCY+Number(v.daily_rate).toFixed(2)+' <span>/ day</span></div>' +
        (v.deposit_amount?'<div style="font-size:.8rem;color:var(--text3)">Deposit: '+CURRENCY+Number(v.deposit_amount).toFixed(2)+'</div>':'') +
        '</div></div>';
    }).join('');
    grid.classList.remove('hidden');
  } catch(e) {
    document.getElementById('vehicles-loading').classList.add('hidden');
    showError('Failed to load vehicles. Please try again.');
  }
}

function selectVehicle(el, id) {
  document.querySelectorAll('.v-card').forEach(c => c.classList.remove('selected'));
  el.classList.add('selected');
  selectedVehicle = vehicles.find(v => v.id === id);
  document.getElementById('btn-to-extras').disabled = false;
}

// Fetch extras
async function loadExtras() {
  try {
    const res = await fetch(API, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_extras',tenant_slug:TENANT_SLUG})});
    const data = await res.json();
    extras = data.extras || [];
    if (extras.length === 0) {
      document.getElementById('no-extras').classList.remove('hidden');
      return;
    }
    const pd = document.getElementById('pickup_date').value;
    const rd = document.getElementById('return_date').value;
    const days = Math.max(1, Math.ceil((new Date(rd) - new Date(pd)) / 86400000));
    document.getElementById('extras-list').innerHTML = extras.map(e => {
      const price = e.flat_fee > 0 ? CURRENCY + Number(e.flat_fee).toFixed(2) + ' (flat)' : CURRENCY + Number(e.daily_rate).toFixed(2) + '/day';
      const totalPrice = e.flat_fee > 0 ? Number(e.flat_fee).toFixed(2) : (Number(e.daily_rate) * days).toFixed(2);
      return '<div class="extra-item" data-id="'+e.id+'" onclick="toggleExtra(this,\\''+e.id+'\\')">' +
        '<div class="extra-check">✓</div>' +
        '<div class="extra-info"><div class="extra-name">'+(e.icon||'')+' '+esc(e.name)+'</div>'+(e.description?'<div class="extra-desc">'+esc(e.description)+'</div>':'')+'</div>' +
        '<div class="extra-price">'+CURRENCY+totalPrice+'</div></div>';
    }).join('');
  } catch(e) { console.error('Failed to load extras', e); }
}

function toggleExtra(el, id) {
  el.classList.toggle('selected');
  if (selectedExtras.has(id)) selectedExtras.delete(id); else selectedExtras.add(id);
}

// Build summary
function buildSummary() {
  const pd = document.getElementById('pickup_date').value;
  const rd = document.getElementById('return_date').value;
  const pt = document.getElementById('pickup_time').value;
  const rt = document.getElementById('return_time').value;
  const days = Math.max(1, Math.ceil((new Date(rd) - new Date(pd)) / 86400000));
  const v = selectedVehicle;
  if (!v) return;

  const rentalTotal = days * v.daily_rate;
  let extrasTotal = 0;
  const selExtras = extras.filter(e => selectedExtras.has(e.id));
  selExtras.forEach(e => { extrasTotal += e.flat_fee > 0 ? Number(e.flat_fee) : Number(e.daily_rate) * days; });

  const pickupLoc = locations.find(l => l.id === document.getElementById('pickup_location').value);
  const returnLoc = locations.find(l => l.id === document.getElementById('return_location').value);
  const pickupFee = pickupLoc?.pickup_fee || 0;
  const dropoffFee = returnLoc?.dropoff_fee || 0;
  const total = rentalTotal + extrasTotal + pickupFee + dropoffFee;

  let html = '<div class="summary-row"><span>🚗 '+esc(v.brand+' '+v.model)+'</span><span>'+days+' day'+(days>1?'s':'')+'</span></div>';
  html += '<div class="summary-row"><span>📅 '+formatDate(pd)+' '+pt+' → '+formatDate(rd)+' '+rt+'</span><span></span></div>';
  if (pickupLoc) html += '<div class="summary-row"><span>📍 '+esc(pickupLoc.name)+'</span><span></span></div>';
  html += '<div class="summary-row"><span>Rental</span><span>'+CURRENCY+rentalTotal.toFixed(2)+'</span></div>';
  selExtras.forEach(e => {
    const ep = e.flat_fee > 0 ? Number(e.flat_fee) : Number(e.daily_rate) * days;
    html += '<div class="summary-row"><span>'+esc(e.name)+'</span><span>'+CURRENCY+ep.toFixed(2)+'</span></div>';
  });
  if (pickupFee > 0) html += '<div class="summary-row"><span>Pickup fee</span><span>'+CURRENCY+pickupFee.toFixed(2)+'</span></div>';
  if (dropoffFee > 0) html += '<div class="summary-row"><span>Dropoff fee</span><span>'+CURRENCY+dropoffFee.toFixed(2)+'</span></div>';
  if (v.deposit_amount) html += '<div class="summary-row"><span>Deposit (refundable)</span><span>'+CURRENCY+Number(v.deposit_amount).toFixed(2)+'</span></div>';
  html += '<div class="summary-row total"><span>Total</span><span>'+CURRENCY+total.toFixed(2)+'</span></div>';

  const cn = document.getElementById('c_first_name').value + ' ' + document.getElementById('c_last_name').value;
  html += '<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">';
  html += '<div class="summary-row"><span>👤 '+esc(cn.trim())+'</span><span>'+esc(document.getElementById('c_email').value)+'</span></div>';
  html += '<div class="summary-row"><span>📞 '+esc(document.getElementById('c_phone').value)+'</span><span></span></div>';
  html += '</div>';

  document.getElementById('summary').innerHTML = html;
}

// Confirm booking
async function confirmBooking() {
  const btn = document.getElementById('btn-confirm');
  btn.disabled = true;
  btn.textContent = 'Booking...';
  document.getElementById('booking-error').classList.add('hidden');

  const pd = document.getElementById('pickup_date').value;
  const rd = document.getElementById('return_date').value;
  const pt = document.getElementById('pickup_time').value;
  const rt = document.getElementById('return_time').value;

  const payload = {
    action: 'create_booking',
    tenant_slug: TENANT_SLUG,
    car_model_id: selectedVehicle.id,
    pickup_date: pd + 'T' + pt + ':00',
    return_date: rd + 'T' + rt + ':00',
    pickup_location_id: document.getElementById('pickup_location').value || undefined,
    return_location_id: document.getElementById('return_location').value || undefined,
    pickup_location_details: document.getElementById('pickup_details').value || undefined,
    extras: Array.from(selectedExtras),
    notes: document.getElementById('c_notes').value,
    customer: {
      first_name: document.getElementById('c_first_name').value,
      last_name: document.getElementById('c_last_name').value,
      email: document.getElementById('c_email').value,
      phone: document.getElementById('c_phone').value,
      country: document.getElementById('c_country').value || undefined,
      city: document.getElementById('c_city').value || undefined,
      address: document.getElementById('c_address').value || undefined,
      driver_license_number: document.getElementById('c_license').value,
      driver_license_expiry: document.getElementById('c_license_expiry').value,
    },
    has_separate_biller: document.getElementById('c_separate_biller') && document.getElementById('c_separate_biller').checked,
    biller_name: document.getElementById('c_biller_name') ? document.getElementById('c_biller_name').value : undefined,
    biller_email: document.getElementById('c_biller_email') ? document.getElementById('c_biller_email').value : undefined,
    biller_address: document.getElementById('c_biller_address') ? document.getElementById('c_biller_address').value : undefined,
  };

  try {
    const res = await fetch(API, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const data = await res.json();
    if (!data.success) {
      document.getElementById('booking-error').textContent = data.error || 'Booking failed. Please try again.';
      document.getElementById('booking-error').classList.remove('hidden');
      btn.disabled = false;
      btn.textContent = 'Confirm Booking ✓';
      return;
    }
    // Upload license image if present (best-effort)
    if (licenseImageData && data.reservation_number) {
      try {
        // We need the client_id - fetch booking to get it
        const bookingRes = await fetch(API, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_booking',tenant_slug:TENANT_SLUG,reservation_number:data.reservation_number,email:document.getElementById('c_email').value})});
        const bookingData = await bookingRes.json();
        if (bookingData.success && bookingData.reservation && bookingData.reservation.client_id) {
          await fetch(API, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'upload_license_image',tenant_slug:TENANT_SLUG,client_id:bookingData.reservation.client_id,image_data:licenseImageData,file_name:licenseFileName||'license.jpg'})});
        }
      } catch(imgErr) { console.warn('License image upload failed (non-blocking)', imgErr); }
    }
    // Success!
    document.getElementById('confirm-ref').textContent = 'Ref: ' + data.reservation_number;
    document.getElementById('confirm-details').textContent =
      'Total: ' + CURRENCY + Number(data.total_amount).toFixed(2) + ' • ' + data.rental_days + ' day' + (data.rental_days>1?'s':'');
    goToStep(5);
  } catch(e) {
    document.getElementById('booking-error').textContent = 'Network error. Please try again.';
    document.getElementById('booking-error').classList.remove('hidden');
    btn.disabled = false;
    btn.textContent = 'Confirm Booking ✓';
  }
}

// Navigation
function goToStep(n) {
  // Validation
  if (n === 1 && currentStep === 0) {
    if (!document.getElementById('pickup_date').value || !document.getElementById('return_date').value) {
      showError('Please select pickup and return dates.'); return;
    }
    if (document.getElementById('return_date').value < document.getElementById('pickup_date').value) {
      showError('Return date must be after pickup date.'); return;
    }
    clearError();
    loadVehicles();
  }
  if (n === 2 && currentStep === 1) {
    if (!selectedVehicle) { showError('Please select a vehicle.'); return; }
    clearError();
    loadExtras();
  }
  if (n === 3 && currentStep === 2) { clearError(); }
  if (n === 4 && currentStep === 3) {
    const required = ['c_first_name','c_last_name','c_email','c_phone','c_license','c_license_expiry'];
    for (const id of required) {
      if (!document.getElementById(id).value.trim()) {
        showError('Please fill in all required fields (*).'); return;
      }
    }
    const today = new Date().toISOString().split('T')[0];
    if (document.getElementById('c_license_expiry').value <= today) {
      showError('License expiry date must be in the future.'); return;
    }
    if (!document.getElementById('c_terms').checked) {
      showError('Please accept the Terms and Conditions.'); return;
    }
    clearError();
    buildSummary();
  }

  document.querySelectorAll('.step-panel').forEach(p => p.classList.add('hidden'));
  document.getElementById('step-' + n).classList.remove('hidden');
  document.querySelectorAll('.step-dot').forEach((d, i) => {
    d.classList.toggle('active', i === n);
    d.classList.toggle('done', i < n);
  });
  currentStep = n;
  window.scrollTo({top: 0, behavior: 'smooth'});
}

function showError(msg) { const el = document.getElementById('error'); el.textContent = msg; el.classList.remove('hidden'); }
function clearError() { document.getElementById('error').classList.add('hidden'); }
function esc(s) { if (!s) return ''; const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
function formatDate(d) { const dt = new Date(d+'T00:00:00'); return dt.toLocaleDateString(undefined, {weekday:'short',month:'short',day:'numeric'}); }

// Init
initTimes();
initDates();
initLicenseUpload();
initBillerToggle();
loadLocations().then(function(){
  // If we have prefill data from the vehicles widget, auto-advance
  if (PREFILL_CAR && PREFILL_PD && PREFILL_RD) {
    // Set dates
    document.getElementById('pickup_date').value = PREFILL_PD;
    document.getElementById('return_date').value = PREFILL_RD;
    document.getElementById('return_date').min = PREFILL_PD;
    // Set times if provided
    if (PREFILL_PT) document.getElementById('pickup_time').value = PREFILL_PT;
    if (PREFILL_RT) document.getElementById('return_time').value = PREFILL_RT;
    // Set location if provided
    if (PREFILL_LOC) {
      var locSel = document.getElementById('pickup_location');
      for (var i = 0; i < locSel.options.length; i++) {
        if (locSel.options[i].value === PREFILL_LOC) { locSel.selectedIndex = i; break; }
      }
      checkPickupDetails();
    }
     // Pre-select the chosen car so step 1 has it ready, but stay on step 0
     // so the user can choose a drop-off location before proceeding
     currentStep = 0;
     loadVehicles().then(function() {
       var found = vehicles.find(function(v) { return v.id === PREFILL_CAR; });
       if (found) {
         selectedVehicle = found;
         document.getElementById('btn-to-extras').disabled = false;
       }
     });
  }
});
</script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: { 
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      ...corsHeaders,
    },
  });
}

// ─── LOADER (Universal JS that reads config from data-* attributes on divs) ──
function handleLoader(_body: any) {
  const apiBase = Deno.env.get("SUPABASE_URL") + "/functions/v1/booking-api";

  // This script scans for all [data-sf-tenant] divs, fetches widget HTML via POST
  // (because Supabase rewrites GET text/html → text/plain), and injects via srcdoc
  const js = `(function(){
  if(window.__sfLoaderDone) return;
  window.__sfLoaderDone = true;
  var API = '${apiBase}';
  var els = document.querySelectorAll('[data-sf-tenant]');
  if(!els.length) return;
  window.addEventListener('message', function(e){
    if(!e.data) return;
    if(e.data.type === 'sf-resize'){
      var frames = document.querySelectorAll('iframe[data-sf]');
      for(var i=0;i<frames.length;i++){
        if(frames[i].contentWindow === e.source){
          frames[i].style.height = e.data.height + 'px';
        }
      }
    }
    // When "Book Now" is clicked inside an iframe, load the full booking widget
    if(e.data.type === 'sf-book'){
      var frames = document.querySelectorAll('iframe[data-sf]');
      for(var i=0;i<frames.length;i++){
        if(frames[i].contentWindow === e.source || frames[i].contentWindow !== e.source){
          var container = frames[i].parentElement;
          var slug = container ? container.getAttribute('data-sf-tenant') : null;
          if(slug) slug = slug.trim().replace(/^\\/+|\\/+$/g, '');
          if(!slug) continue;
          var frame = frames[i];
          frame.style.minHeight = '900px';
          frame.srcdoc = '<html><body style="margin:0;padding:40px;text-align:center;font-family:sans-serif;color:#94a3b8"><div style="display:inline-block;width:28px;height:28px;border:3px solid #e2e8f0;border-top-color:#3B82F6;border-radius:50%;animation:spin .6s linear infinite"></div><p>Loading booking form...</p><style>@keyframes spin{to{transform:rotate(360deg)}}</style></body></html>';
          var payload = {action: 'get_booking_widget', tenant_slug: slug};
          if(e.data.carModelId) payload.prefill_car_model_id = e.data.carModelId;
          if(e.data.pickupDate) payload.prefill_pickup_date = e.data.pickupDate;
          if(e.data.returnDate) payload.prefill_return_date = e.data.returnDate;
          if(e.data.pickupTime) payload.prefill_pickup_time = e.data.pickupTime;
          if(e.data.returnTime) payload.prefill_return_time = e.data.returnTime;
          if(e.data.pickupLocationId) payload.prefill_pickup_location_id = e.data.pickupLocationId;
          fetch(API, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
          })
          .then(function(r){ return r.text(); })
          .then(function(html){ frame.srcdoc = html; });
          break;
        }
      }
    }
    // Relay hero search to all vehicle widget iframes
    if(e.data.type === 'sf-search'){
      var frames = document.querySelectorAll('iframe[data-sf]');
      for(var i=0;i<frames.length;i++){
        if(frames[i].contentWindow !== e.source){
          frames[i].contentWindow.postMessage(e.data,'*');
        }
      }
    }
  });
  els.forEach(function(el){
    var slug = el.getAttribute('data-sf-tenant') || '';
    // Normalize: strip leading/trailing slashes and whitespace so users can paste
    // either "tenant-slug" or "/tenant-slug" — both work.
    slug = slug.trim().replace(/^\\/+|\\/+$/g, '');
    var widget = el.getAttribute('data-sf-widget') || 'vehicles';
    var minH = el.getAttribute('data-sf-height') || (widget === 'hero' ? '200' : '600');
    el.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8">Loading...</div>';
    fetch(API, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action: 'widget', tenant_slug: slug, widget: widget})
    })
    .then(function(r){ return r.text(); })
    .then(function(html){
      var iframe = document.createElement('iframe');
      iframe.setAttribute('data-sf','1');
      iframe.style.cssText = 'width:100%;border:none;min-height:' + minH + 'px;display:block;';
      el.innerHTML = '';
      el.appendChild(iframe);
      iframe.srcdoc = html;
    })
    .catch(function(err){
      el.innerHTML = '<p style="color:red;padding:20px">Failed to load widget</p>';
    });
  });
})();`;

  return new Response(js, {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      ...corsHeaders,
    },
  });
}

// ─── EMBED SCRIPT (JavaScript snippet for WordPress/any site) ──────────────
function handleGetEmbedScript(body: any) {
  const apiBase = Deno.env.get("SUPABASE_URL") + "/functions/v1/booking-api";

  const script = `(function(){
  if(window.__sfLoaded) return;
  window.__sfLoaded = true;

  function init(){
    var containers = document.querySelectorAll('[data-suavefleet]');
    if(!containers.length) return;

    var API = "${apiBase}";

  function escHtml(s){
    var d=document.createElement('div');d.textContent=s||'';return d.innerHTML;
  }

  // Currency map for symbol resolution
  var currencyMap = {'EUR':'€','USD':'$','GBP':'£','XCG':'cg','ANG':'ƒ','AWG':'ƒ'};

  containers.forEach(function(el){
    var slug = el.getAttribute('data-tenant');
    var widget = el.getAttribute('data-widget') || 'vehicles';
    var bookingUrl = el.getAttribute('data-booking-url') || '';
    if(!slug){el.innerHTML='<p style="color:red">Missing data-tenant attribute</p>';return;}

    // Resolve widget style overrides from data-* attributes
    var styleOverrides = {
      primaryColor: el.getAttribute('data-primary-color') || '',
      secondaryColor: el.getAttribute('data-secondary-color') || '',
      textColor: el.getAttribute('data-text-color') || '',
      borderRadius: el.getAttribute('data-border-radius') || '',
      fontFamily: el.getAttribute('data-font') || '',
      buttonStyle: el.getAttribute('data-button-style') || '',
      showLogo: el.getAttribute('data-show-logo') || ''
    };

    if(widget === 'vehicles') renderVehicles(el, slug, bookingUrl, styleOverrides);
    else if(widget === 'booking') renderBookingWidget(el, slug);
    else if(widget === 'hero') renderHero(el, slug, styleOverrides);
    else el.innerHTML='<p style="color:red">Unknown widget: '+widget+'</p>';
  });

  function resolveStyles(settings, tenant, overrides){
    var s = (settings && settings.settings) || {};
    var t = tenant || {};
    return {
      primary: overrides.primaryColor || s.widget_primary_color || t.primary_color || '#3B82F6',
      secondary: overrides.secondaryColor || s.widget_secondary_color || '#f8fafc',
      text: overrides.textColor || s.widget_text_color || '#1e293b',
      radius: overrides.borderRadius || s.widget_border_radius || '12',
      font: overrides.fontFamily || (s.widget_font_family && s.widget_font_family !== 'system' ? s.widget_font_family : ''),
      btnStyle: overrides.buttonStyle || s.widget_button_style || 'rounded',
      showLogo: overrides.showLogo || s.widget_show_logo || 'true'
    };
  }

  function fontStack(f){
    if(!f) return "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif";
    return "'"+f+"',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif";
  }

  function btnRadius(style, radius){
    if(style==='pill') return '9999px';
    if(style==='square') return '4px';
    return radius+'px';
  }

  // ─── HERO WIDGET ─────────────────────────────────────────────
  function renderHero(el, slug, overrides){
    el.innerHTML='<div style="text-align:center;padding:20px;color:#64748b;font-family:-apple-system,BlinkMacSystemFont,sans-serif">Loading...</div>';
    Promise.all([
      fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_settings',tenant_slug:slug})}).then(function(r){return r.json()}),
      fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_locations',tenant_slug:slug})}).then(function(r){return r.json()})
    ]).then(function(results){
      var settings = results[0], locsData = results[1];
      var ws = resolveStyles(settings, settings.tenant, overrides);
      var primaryColor = ws.primary;
      var locations = (locsData.locations || []);
      var today = new Date().toISOString().split('T')[0];
      var ff = fontStack(ws.font);
      var br = btnRadius(ws.btnStyle, ws.radius);

      // Google Fonts import if custom font
      var fontImport = '';
      if(ws.font){fontImport='<link href="https://fonts.googleapis.com/css2?family='+encodeURIComponent(ws.font)+':wght@400;600;700&display=swap" rel="stylesheet">';}

      // Generate time options
      var timeOpts = '';
      for(var h=0;h<24;h++){for(var mi=0;mi<2;mi++){var t=String(h).padStart(2,'0')+':'+(mi===0?'00':'30');timeOpts+='<option value="'+t+'">'+t+'</option>';}}
      var pickupTimeOpts = timeOpts.replace('value="09:00"','value="09:00" selected');
      var returnTimeOpts = timeOpts.replace('value="18:00"','value="18:00" selected');

      // Location options
      var locOpts = '<option value="">Select location...</option>';
      locations.forEach(function(l){locOpts+='<option value="'+l.id+'">'+escHtml(l.name)+'</option>';});

      var css = '<style>'
        +'.sfh{font-family:'+ff+';background:#fff;border-radius:'+ws.radius+'px;box-shadow:0 4px 24px rgba(0,0,0,.08);padding:20px 24px;margin:0 auto}'
        +'.sfh-row{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap}'
        +'.sfh-field{flex:1;min-width:140px}'
        +'.sfh-field label{display:block;font-size:.78rem;font-weight:600;color:'+ws.text+';margin-bottom:4px;text-transform:uppercase;letter-spacing:.5px;opacity:.7}'
        +'.sfh-field input,.sfh-field select{width:100%;padding:10px 12px;border:1.5px solid #e2e8f0;border-radius:'+ws.radius+'px;font-size:.95rem;color:'+ws.text+';background:'+ws.secondary+';transition:border-color .2s;outline:none;appearance:none;-webkit-appearance:none;font-family:inherit}'
        +'.sfh-field input:focus,.sfh-field select:focus{border-color:'+primaryColor+'}'
        +'.sfh-field select{background:'+ws.secondary+' url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'12\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%2394a3b8\' stroke-width=\'2\'%3E%3Cpath d=\'M6 9l6 6 6-6\'/%3E%3C/svg%3E") no-repeat right 12px center}'
        +'.sfh-btn{padding:12px 28px;background:'+primaryColor+';color:#fff;border:none;border-radius:'+br+';font-size:.95rem;font-weight:700;cursor:pointer;transition:opacity .2s;white-space:nowrap;min-width:160px;font-family:inherit}'
        +'.sfh-btn:hover{opacity:.88}'
        +'.sfh-btn:disabled{opacity:.5;cursor:not-allowed}'
        +'@media(max-width:768px){.sfh-row{flex-direction:column}.sfh-field{min-width:100%}.sfh-btn{width:100%}}'
        +'</style>';

      el.innerHTML = fontImport + css + '<div class="sfh"><div class="sfh-row">'
        +'<div class="sfh-field"><label>Pickup Date</label><input type="date" id="sfh-pickup-'+slug+'" min="'+today+'" value=""></div>'
        +'<div class="sfh-field"><label>Pickup Time</label><select id="sfh-pt-'+slug+'">'+pickupTimeOpts+'</select></div>'
        +'<div class="sfh-field"><label>Return Date</label><input type="date" id="sfh-return-'+slug+'" min="'+today+'" value=""></div>'
        +'<div class="sfh-field"><label>Return Time</label><select id="sfh-rt-'+slug+'">'+returnTimeOpts+'</select></div>'
        +(locations.length>0?'<div class="sfh-field"><label>Location</label><select id="sfh-loc-'+slug+'">'+locOpts+'</select></div>':'')
        +'<div><button class="sfh-btn" id="sfh-search-'+slug+'">🔍 Search Cars</button></div>'
        +'</div></div>';

      // Auto-constrain return date
      var pickupEl = document.getElementById('sfh-pickup-'+slug);
      var returnEl = document.getElementById('sfh-return-'+slug);
      if(pickupEl && returnEl){
        pickupEl.addEventListener('change',function(){
          returnEl.min = pickupEl.value;
          if(returnEl.value && returnEl.value < pickupEl.value) returnEl.value = pickupEl.value;
        });
      }

      // Search button
      var searchBtn = document.getElementById('sfh-search-'+slug);
      if(searchBtn) searchBtn.addEventListener('click',function(){
        var pickup = pickupEl ? pickupEl.value : '';
        var returnD = returnEl ? returnEl.value : '';
        var pickupTime = document.getElementById('sfh-pt-'+slug);
        var returnTime = document.getElementById('sfh-rt-'+slug);
        var locEl = document.getElementById('sfh-loc-'+slug);

        if(!pickup || !returnD){alert('Please select pickup and return dates.');return;}
        if(returnD < pickup){alert('Return date must be after pickup date.');return;}

        // Dispatch custom event for vehicles widget
        var detail = {
          pickup: pickup,
          returnDate: returnD,
          pickupTime: pickupTime ? pickupTime.value : '09:00',
          returnTime: returnTime ? returnTime.value : '18:00',
          locationId: locEl ? locEl.value : ''
        };
        document.dispatchEvent(new CustomEvent('suavefleet-search',{detail:detail}));
        // Also postMessage to parent for cross-iframe relay (loader-based embeds)
        window.parent.postMessage({type:'sf-search',pickup:detail.pickup,returnDate:detail.returnDate,pickupTime:detail.pickupTime,returnTime:detail.returnTime,locationId:detail.locationId},'*');
      });
    }).catch(function(){el.innerHTML='<p style="color:red">Failed to load search bar</p>';});
  }

  // ─── VEHICLES WIDGET (with filters + hero integration) ──────
  function renderVehicles(el, slug, bookingUrl, overrides){
    el.innerHTML='<div style="text-align:center;padding:40px;color:#64748b;font-family:-apple-system,BlinkMacSystemFont,sans-serif">Loading vehicles...</div>';

    // State for filters and search
    var allVehicles = [];
    var primaryColor = '#3B82F6';
    var currency = '€';
    var searchDates = null; // {pickup, returnDate, pickupTime, returnTime}
    var ws = null; // resolved widget styles

    // Listen for hero search events (same-page custom events)
    document.addEventListener('suavefleet-search', function(e){
      searchDates = e.detail;
      loadAndRender();
    });
    // Listen for hero search events relayed via postMessage (cross-iframe)
    window.addEventListener('message', function(e){
      if(e.data && e.data.type === 'sf-search'){
        searchDates = {pickup:e.data.pickup, returnDate:e.data.returnDate, pickupTime:e.data.pickupTime, returnTime:e.data.returnTime, locationId:e.data.locationId};
        loadAndRender();
      }
    });

    function loadAndRender(){
      var fetchBody = {action:'get_vehicles',tenant_slug:slug};
      if(searchDates && searchDates.pickup && searchDates.returnDate){
        fetchBody.pickup_date = searchDates.pickup + 'T' + (searchDates.pickupTime||'09:00') + ':00';
        fetchBody.return_date = searchDates.returnDate + 'T' + (searchDates.returnTime||'18:00') + ':00';
      }

      el.innerHTML='<div style="text-align:center;padding:40px;color:#64748b;font-family:-apple-system,BlinkMacSystemFont,sans-serif"><div style="display:inline-block;width:24px;height:24px;border:3px solid #e2e8f0;border-top-color:'+primaryColor+';border-radius:50%;animation:sfvspin .6s linear infinite"></div><p style="margin-top:8px">Loading vehicles...</p><style>@keyframes sfvspin{to{transform:rotate(360deg)}}</style></div>';

      Promise.all([
        fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(fetchBody)}).then(function(r){return r.json()}),
        fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_settings',tenant_slug:slug})}).then(function(r){return r.json()})
      ]).then(function(results){
        var data = results[0], settings = results[1];
        if(!data.success){el.innerHTML='<p style="color:red">'+escHtml(data.error)+'</p>';return;}

        var currCode = (settings.settings && settings.settings.currency) || 'EUR';
        currency = (settings.settings && settings.settings.currency_symbol) || currencyMap[currCode] || currCode+' ';
        ws = resolveStyles(settings, settings.tenant, overrides);
        primaryColor = ws.primary;
        allVehicles = data.vehicles || [];

        renderWithFilters();
      }).catch(function(){el.innerHTML='<p style="color:red">Failed to load vehicles</p>';});
    }

    function renderWithFilters(){
      // Extract filter options from vehicles
      var categories = [], transmissions = [], fuelTypes = [];
      var minPrice = Infinity, maxPrice = 0;
      allVehicles.forEach(function(v){
        if(v.category && categories.indexOf(v.category)===-1) categories.push(v.category);
        if(v.transmission && transmissions.indexOf(v.transmission)===-1) transmissions.push(v.transmission);
        if(v.fuel_type && fuelTypes.indexOf(v.fuel_type)===-1) fuelTypes.push(v.fuel_type);
        var p = Number(v.daily_rate);
        if(p<minPrice) minPrice=p;
        if(p>maxPrice) maxPrice=p;
      });
      if(minPrice===Infinity) minPrice=0;
      maxPrice = Math.ceil(maxPrice/10)*10 || 100;

      var filterState = {categories:[],transmissions:[],fuelTypes:[],priceMax:maxPrice};

      function applyFilters(){
        return allVehicles.filter(function(v){
          if(filterState.categories.length>0 && filterState.categories.indexOf(v.category)===-1) return false;
          if(filterState.transmissions.length>0 && filterState.transmissions.indexOf(v.transmission)===-1) return false;
          if(filterState.fuelTypes.length>0 && filterState.fuelTypes.indexOf(v.fuel_type)===-1) return false;
          if(Number(v.daily_rate)>filterState.priceMax) return false;
          return true;
        });
      }

      function hasActiveFilters(){
        return filterState.categories.length>0||filterState.transmissions.length>0||filterState.fuelTypes.length>0||filterState.priceMax<maxPrice;
      }

      function renderGrid(){
        var filtered = applyFilters();

        // CSS - use resolved widget styles
        var ff = ws ? fontStack(ws.font) : "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif";
        var br = ws ? btnRadius(ws.btnStyle, ws.radius) : '8px';
        var rd = ws ? ws.radius : '12';
        var tc = ws ? ws.text : '#1e293b';
        var sc = ws ? ws.secondary : '#f8fafc';
        var fontImport = '';
        if(ws && ws.font){fontImport='<link href="https://fonts.googleapis.com/css2?family='+encodeURIComponent(ws.font)+':wght@400;600;700;800&display=swap" rel="stylesheet">';}

        var css = fontImport + '<style>'
          +'.sfv{font-family:'+ff+';color:'+tc+'}'
          +'.sfv-date-banner{background:linear-gradient(135deg,'+primaryColor+'10,'+primaryColor+'05);border:1px solid '+primaryColor+'30;border-radius:'+rd+'px;padding:10px 16px;margin-bottom:16px;display:flex;align-items:center;gap:8px;font-size:.9rem;color:'+primaryColor+';font-weight:600}'
          +'.sfv-filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:20px;align-items:center}'
          +'.sfv-pill{padding:6px 14px;border-radius:20px;border:1.5px solid #e2e8f0;background:#fff;font-size:.85rem;color:'+tc+';cursor:pointer;transition:all .15s;font-family:inherit;outline:none;opacity:.8}'
          +'.sfv-pill:hover{border-color:'+primaryColor+';color:'+primaryColor+';opacity:1}'
          +'.sfv-pill.active{background:'+primaryColor+';color:#fff;border-color:'+primaryColor+';opacity:1}'
          +'.sfv-clear{padding:6px 14px;border-radius:20px;border:1.5px dashed #e2e8f0;background:transparent;font-size:.85rem;color:#94a3b8;cursor:pointer;transition:all .15s;font-family:inherit;outline:none}'
          +'.sfv-clear:hover{border-color:#dc2626;color:#dc2626}'
          +'.sfv-label{font-size:.75rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.5px;margin-right:4px}'
          +'.sfv-sep{width:1px;height:24px;background:#e2e8f0;margin:0 4px}'
          +'.sfv-price-filter{display:flex;align-items:center;gap:8px;font-size:.85rem;color:'+tc+'}'
          +'.sfv-price-filter input[type=range]{width:100px;accent-color:'+primaryColor+'}'
          +'.sfv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:24px;padding:0}'
          +'.sfv-card{background:#fff;border-radius:'+rd+'px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.1);transition:box-shadow .2s,transform .2s,opacity .3s}'
          +'.sfv-card:hover{box-shadow:0 10px 25px rgba(0,0,0,.1);transform:translateY(-2px)}'
          +'.sfv-img{width:100%;height:200px;object-fit:cover;background:'+sc+'}'
          +'.sfv-info{padding:16px}'
          +'.sfv-name{font-size:1.2rem;font-weight:700;margin-bottom:8px;color:'+tc+'}'
          +'.sfv-year{font-weight:400;color:#64748b;font-size:.9rem}'
          +'.sfv-specs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}'
          +'.sfv-spec{font-size:.85rem;color:'+tc+';background:'+sc+';padding:3px 8px;border-radius:6px;opacity:.8}'
          +'.sfv-features{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}'
          +'.sfv-feat{font-size:.78rem;color:#334155;background:#e0f2fe;padding:2px 8px;border-radius:20px}'
          +'.sfv-price-row{display:flex;align-items:baseline;gap:4px;margin-bottom:4px}'
          +'.sfv-price{font-size:1.4rem;font-weight:800;color:'+primaryColor+'}'
          +'.sfv-per{font-size:.9rem;color:#64748b}'
          +'.sfv-deposit{font-size:.8rem;color:#94a3b8;margin-bottom:12px}'
          +'.sfv-btn{display:block;text-align:center;background:'+primaryColor+';color:#fff;padding:10px 16px;border-radius:'+br+';text-decoration:none;font-weight:600;font-size:.95rem;transition:opacity .2s;border:none;cursor:pointer;width:100%;font-family:inherit}'
          +'.sfv-btn:hover{opacity:.9}'
          +'.sfv-empty{text-align:center;padding:40px;color:#64748b;font-size:1.1rem}'
          +'.sfv-count{font-size:.85rem;color:#94a3b8;margin-bottom:12px}'
          +'@media(max-width:640px){.sfv-grid{grid-template-columns:1fr;gap:16px}}'
          +'</style>';

        var html = css + '<div class="sfv">';

        // Date banner if searching by dates
        if(searchDates && searchDates.pickup && searchDates.returnDate){
          var fd = function(d){var dt=new Date(d+"T00:00:00");return dt.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});};
          html+='<div class="sfv-date-banner">📅 Showing available vehicles for '+fd(searchDates.pickup)+' → '+fd(searchDates.returnDate)+'</div>';
        }

        // Filter bar (only if there are options)
        if(categories.length>1||transmissions.length>1||fuelTypes.length>1||maxPrice>0){
          html+='<div class="sfv-filters">';

          // Categories
          if(categories.length>1){
            html+='<span class="sfv-label">Category</span>';
            categories.forEach(function(c){
              var active = filterState.categories.indexOf(c)!==-1;
              html+='<button class="sfv-pill'+(active?' active':'')+'" data-filter="category" data-value="'+escHtml(c)+'">'+escHtml(c)+'</button>';
            });
            html+='<div class="sfv-sep"></div>';
          }

          // Transmissions
          if(transmissions.length>1){
            html+='<span class="sfv-label">Transmission</span>';
            transmissions.forEach(function(t){
              var active = filterState.transmissions.indexOf(t)!==-1;
              html+='<button class="sfv-pill'+(active?' active':'')+'" data-filter="transmission" data-value="'+escHtml(t)+'">'+escHtml(t)+'</button>';
            });
            html+='<div class="sfv-sep"></div>';
          }

          // Fuel types
          if(fuelTypes.length>1){
            html+='<span class="sfv-label">Fuel</span>';
            fuelTypes.forEach(function(f){
              var active = filterState.fuelTypes.indexOf(f)!==-1;
              html+='<button class="sfv-pill'+(active?' active':'')+'" data-filter="fuel" data-value="'+escHtml(f)+'">'+escHtml(f)+'</button>';
            });
            html+='<div class="sfv-sep"></div>';
          }

          // Price range
          if(maxPrice>0){
            html+='<div class="sfv-price-filter"><span class="sfv-label">Max Price</span><input type="range" min="0" max="'+maxPrice+'" value="'+filterState.priceMax+'" id="sfv-price-range-'+slug+'"><span id="sfv-price-label-'+slug+'">'+currency+filterState.priceMax+'</span></div>';
          }

          // Clear button
          if(hasActiveFilters()){
            html+='<button class="sfv-clear" id="sfv-clear-'+slug+'">✕ Clear</button>';
          }

          html+='</div>';
        }

        // Count
        html+='<div class="sfv-count">'+filtered.length+' vehicle'+(filtered.length!==1?'s':'')+' found</div>';

        // Grid
        if(filtered.length===0){
          html+='<div class="sfv-empty">No vehicles match your filters.'+(hasActiveFilters()?' Try clearing some filters.':'')+'</div>';
        } else {
          html+='<div class="sfv-grid">';
          filtered.forEach(function(v){
            var img = v.image_url || 'https://placehold.co/400x250/e2e8f0/64748b?text=No+Image';
            var feats = (v.features||[]).slice(0,4).map(function(f){return '<span class="sfv-feat">'+escHtml(f)+'</span>';}).join('');
            var btn = bookingUrl
              ? '<a href="'+escHtml(bookingUrl)+'?car_model_id='+v.id+'" class="sfv-btn" target="_top">Book Now</a>'
              : '<button class="sfv-btn sfv-book-inline" data-carid="'+v.id+'">Book Now</button>';
            html+='<div class="sfv-card">'
              +'<img src="'+escHtml(img)+'" alt="'+escHtml(v.brand+' '+v.model)+'" class="sfv-img" loading="lazy"/>'
              +'<div class="sfv-info">'
              +'<h3 class="sfv-name">'+escHtml(v.brand)+' '+escHtml(v.model)+(v.year?' <span class="sfv-year">('+v.year+')</span>':'')+'</h3>'
              +'<div class="sfv-specs">'
              +(v.seats?'<span class="sfv-spec">👤 '+v.seats+' seats</span>':'')
              +(v.transmission?'<span class="sfv-spec">⚙️ '+escHtml(v.transmission)+'</span>':'')
              +(v.fuel_type?'<span class="sfv-spec">⛽ '+escHtml(v.fuel_type)+'</span>':'')
              +(v.category?'<span class="sfv-spec">🏷️ '+escHtml(v.category)+'</span>':'')
              +'</div>'
              +(feats?'<div class="sfv-features">'+feats+'</div>':'')
              +'<div class="sfv-price-row"><span class="sfv-price">'+escHtml(currency)+Number(v.daily_rate).toFixed(2)+'</span><span class="sfv-per">/ day</span></div>'
              +(v.deposit_amount?'<div class="sfv-deposit">Deposit: '+escHtml(currency)+Number(v.deposit_amount).toFixed(2)+'</div>':'')
              +btn
              +'</div></div>';
          });
          html+='</div>';
        }

        html+='</div>';
        el.innerHTML = html;

        // Bind filter events
        el.querySelectorAll('.sfv-pill').forEach(function(pill){
          pill.addEventListener('click',function(){
            var type = pill.getAttribute('data-filter');
            var val = pill.getAttribute('data-value');
            var arr = type==='category'?filterState.categories:type==='transmission'?filterState.transmissions:filterState.fuelTypes;
            var idx = arr.indexOf(val);
            if(idx===-1) arr.push(val); else arr.splice(idx,1);
            renderGrid();
          });
        });

        // Price range
        var priceRange = document.getElementById('sfv-price-range-'+slug);
        var priceLabel = document.getElementById('sfv-price-label-'+slug);
        if(priceRange){
          priceRange.addEventListener('input',function(){
            filterState.priceMax = parseInt(priceRange.value);
            if(priceLabel) priceLabel.textContent = currency + filterState.priceMax;
          });
          priceRange.addEventListener('change',function(){
            filterState.priceMax = parseInt(priceRange.value);
            renderGrid();
          });
        }

        // Clear filters
        var clearBtn = document.getElementById('sfv-clear-'+slug);
        if(clearBtn) clearBtn.addEventListener('click',function(){
          filterState.categories=[];filterState.transmissions=[];filterState.fuelTypes=[];filterState.priceMax=maxPrice;
          renderGrid();
        });

        // Inline booking handlers
        el.querySelectorAll('.sfv-book-inline').forEach(function(a){
          a.addEventListener('click', function(e){
            e.preventDefault();
            el.setAttribute('data-widget','booking');
            renderBookingWidget(el, slug);
          });
        });
      }

      renderGrid();
    }

    // Initial load
    loadAndRender();
  }

  function renderBookingWidget(el, slug){
    el.innerHTML='<div style="text-align:center;padding:40px;color:#64748b"><div style="display:inline-block;width:28px;height:28px;border:3px solid #e2e8f0;border-top-color:#3B82F6;border-radius:50%;animation:bwspin .6s linear infinite"></div><p style="margin-top:12px">Loading booking widget...</p><style>@keyframes bwspin{to{transform:rotate(360deg)}}</style></div>';
    Promise.all([
      fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_settings',tenant_slug:slug})}).then(function(r){return r.json()}),
      fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_vehicles',tenant_slug:slug})}).then(function(r){return r.json()}),
      fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_extras',tenant_slug:slug})}).then(function(r){return r.json()}),
      fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_locations',tenant_slug:slug})}).then(function(r){return r.json()})
    ]).then(function(results){
      var settings = results[0], vehiclesData = results[1], extrasData = results[2], locationsData = results[3];
      if(!vehiclesData.success){el.innerHTML='<p style="color:red">'+escHtml(vehiclesData.error)+'</p>';return;}
      var currCode = (settings.settings && settings.settings.currency) || 'EUR';
      var currency = (settings.settings && settings.settings.currency_symbol) || currencyMap[currCode] || currCode+' ';
      var taxRate = parseFloat((settings.settings && settings.settings.tax_rate) || '0');
      var vehicles = vehiclesData.vehicles || [];
      var extras = (extrasData.extras || []).filter(function(e){return e.is_active !== false});
      var locations = (locationsData.locations || []).filter(function(l){return l.is_active !== false});
      var today = new Date().toISOString().split('T')[0];

      var state = {step:1,pickup:'',returnD:'',pickupTime:'09:00',returnTime:'18:00',selectedCar:null,selectedExtras:[],pickupLoc:'',returnLoc:'',pickupLocDetails:'',termsAccepted:false,licenseImageData:null,licenseFileName:null,hasSeparateBiller:false,billerName:'',billerEmail:'',billerAddress:'',customer:{first_name:'',last_name:'',email:'',phone:'',driver_license_number:'',driver_license_expiry:'',address:'',city:'',country:''},_error:''};

      function render(){
        var primaryColor = (settings.tenant && settings.tenant.primary_color) || '#3B82F6';
        var logoUrl = (settings.tenant && settings.tenant.logo_url) || '';
        var tenantName = (settings.tenant && settings.tenant.name) || '';
        var html = '<div class="bw-widget" style="font-family:-apple-system,BlinkMacSystemFont,\\'Segoe UI\\',Roboto,sans-serif;max-width:960px;margin:0 auto">';

        // Inline styles
        html += '<style>';
        html += ':root{--bw-primary:'+primaryColor+'}';
        html += '.bw-card{background:#fff;border-radius:14px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:20px;margin-bottom:16px}';
        html += '.bw-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}@media(max-width:500px){.bw-row{grid-template-columns:1fr}}';
        html += '.bw-field{margin-bottom:12px}';
        html += '.bw-card label{display:block;font-size:.85rem;font-weight:600;margin-bottom:4px;color:#1e293b}';
        html += '.bw-card input,.bw-card select,.bw-card textarea{width:100%;padding:10px 12px;border:1.5px solid #e2e8f0;border-radius:10px;font-size:.95rem;color:#1e293b;background:#f8fafc;transition:border-color .2s;outline:none;box-sizing:border-box}';
        html += '.bw-card input:focus,.bw-card select:focus{border-color:'+primaryColor+'}';
        html += '.bw-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:12px 24px;border:none;border-radius:10px;font-size:.95rem;font-weight:600;cursor:pointer;transition:all .2s;background:'+primaryColor+';color:#fff}';
        html += '.bw-btn:hover{opacity:.88}.bw-btn:disabled{opacity:.5;cursor:not-allowed}';
        html += '.bw-btn-outline{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:12px 24px;border:1.5px solid #e2e8f0;border-radius:10px;font-size:.95rem;font-weight:600;cursor:pointer;background:transparent;color:#1e293b;transition:all .2s}';
        html += '.bw-btn-outline:hover{background:#f8fafc}';
        html += '.bw-actions{display:flex;justify-content:space-between;margin-top:20px;gap:12px}';
        html += '.bw-error{color:#dc2626;background:#fef2f2;padding:10px 14px;border-radius:10px;font-size:.9rem;margin-bottom:12px}';
        html += '.bw-car-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;margin-bottom:16px}';
        html += '.bw-car{background:#fff;border:2px solid #e2e8f0;border-radius:12px;overflow:hidden;cursor:pointer;transition:all .2s}';
        html += '.bw-car:hover{border-color:'+primaryColor+'}.bw-car.selected{border-color:'+primaryColor+';box-shadow:0 0 0 3px '+primaryColor+'20}';
        html += '.bw-car-img{width:100%;height:160px;object-fit:cover;background:#f1f5f9}';
        html += '.bw-car-info{padding:12px}.bw-car-name{font-size:1rem;font-weight:700;margin-bottom:4px}';
        html += '.bw-car-specs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}.bw-car-spec{font-size:.78rem;color:#64748b;background:#f1f5f9;padding:2px 7px;border-radius:5px}';
        html += '.bw-car-price{font-size:1.1rem;font-weight:800;color:'+primaryColor+'}.bw-car-price span{font-size:.85rem;font-weight:400;color:#64748b}';
        html += '.bw-extra{display:flex;align-items:center;gap:12px;padding:12px;border:1.5px solid #e2e8f0;border-radius:10px;margin-bottom:8px;cursor:pointer;transition:all .2s}';
        html += '.bw-extra:hover{border-color:'+primaryColor+'}.bw-extra.selected{border-color:'+primaryColor+';background:'+primaryColor+'08}';
        html += '.bw-extra-check{width:20px;height:20px;border:2px solid #e2e8f0;border-radius:4px;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:all .2s;font-size:12px}';
        html += '.bw-extra.selected .bw-extra-check{background:'+primaryColor+';border-color:'+primaryColor+';color:#fff}';
        html += '.bw-extra-info{flex:1}.bw-extra-name{font-weight:600;font-size:.95rem}.bw-extra-desc{font-size:.8rem;color:#64748b}';
        html += '.bw-extra-price{font-weight:700;color:'+primaryColor+';white-space:nowrap}';
        html += '.bw-summary{background:#f8fafc;border-radius:10px;padding:16px;margin-bottom:16px}';
        html += '.bw-summary-row{display:flex;justify-content:space-between;margin-bottom:6px;font-size:.9rem}';
        html += '.bw-summary-total{display:flex;justify-content:space-between;font-weight:700;font-size:1.1rem;border-top:1px solid #e2e8f0;padding-top:8px;margin-top:8px}';
        html += '.bw-success{text-align:center;padding:32px 16px}.bw-success-icon{font-size:3rem;margin-bottom:12px}';
        html += '.bw-ref{font-size:1.1rem;font-weight:700;color:'+primaryColor+';margin:8px 0}';
        html += '.bw-terms{margin-top:16px;padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc}';
        html += '.bw-terms label{display:flex;align-items:flex-start;gap:10px;cursor:pointer;font-weight:400;font-size:.9rem;line-height:1.4}';
        html += '.bw-terms input{margin-top:3px;width:18px;height:18px;accent-color:'+primaryColor+';flex-shrink:0;cursor:pointer}';
        html += '.bw-upload-area{display:flex;align-items:center;gap:8px;padding:14px;border:2px dashed #e2e8f0;border-radius:10px;cursor:pointer;color:#64748b;font-size:.9rem;transition:border-color .2s;font-weight:400;margin-top:4px}';
        html += '.bw-upload-area:hover{border-color:'+primaryColor+'}';
        html += '.bw-upload-preview{position:relative;display:inline-block;margin-top:8px}.bw-upload-preview img{height:120px;border-radius:8px;border:1px solid #e2e8f0;object-fit:cover}';
        html += '.bw-upload-remove{position:absolute;top:-8px;right:-8px;width:24px;height:24px;border-radius:50%;background:#dc2626;color:#fff;border:none;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center}';
        html += '.bw-steps{display:flex;gap:4px;margin-bottom:20px}.bw-step{flex:1;height:4px;border-radius:2px;background:#e2e8f0;transition:background .3s}.bw-step.active{background:'+primaryColor+'}.bw-step.done{background:'+primaryColor+';opacity:.5}';
        html += '</style>';

        // Steps indicator
        html += '<div class="bw-steps">';
        for(var si=1;si<=4;si++) html+='<div class="bw-step'+(si===state.step?' active':'')+(si<state.step?' done':'')+'"></div>';
        html += '</div>';

        // Error
        if(state._error) html+='<div class="bw-error">'+escHtml(state._error)+'</div>';

        if(state.step===1){
          html += '<div class="bw-card"><h2>📅 When do you need a car?</h2>';
          html += '<div class="bw-row"><div><label>Pickup Date *</label><input type="date" id="bw-pickup" value="'+state.pickup+'" min="'+today+'"></div><div><label>Pickup Time</label><select id="bw-pickuptime">';
          for(var h=0;h<24;h++){for(var mi=0;mi<2;mi++){var t=String(h).padStart(2,'0')+':'+(mi===0?'00':'30');html+='<option value="'+t+'"'+(t===state.pickupTime?' selected':'')+'>'+t+'</option>';}}
          html += '</select></div></div>';
          html += '<div class="bw-row"><div><label>Return Date *</label><input type="date" id="bw-return" value="'+state.returnD+'" min="'+(state.pickup||today)+'"></div><div><label>Return Time</label><select id="bw-returntime">';
          for(var h2=0;h2<24;h2++){for(var mi2=0;mi2<2;mi2++){var t2=String(h2).padStart(2,'0')+':'+(mi2===0?'00':'30');html+='<option value="'+t2+'"'+(t2===state.returnTime?' selected':'')+'>'+t2+'</option>';}}
          html += '</select></div></div>';
          if(locations.length>0){
            html += '<div class="bw-row"><div><label>Pickup Location</label><select id="bw-ploc"><option value="">Select location...</option>';
            locations.forEach(function(l){html+='<option value="'+l.id+'"'+(state.pickupLoc===l.id?' selected':'')+'>'+escHtml(l.name)+(l.pickup_fee?' (+'+currency+l.pickup_fee+')':'')+'</option>';});
            html += '</select></div><div><label>Return Location</label><select id="bw-rloc"><option value="">Same as pickup</option>';
            locations.forEach(function(l){html+='<option value="'+l.id+'"'+(state.returnLoc===l.id?' selected':'')+'>'+escHtml(l.name)+(l.dropoff_fee?' (+'+currency+l.dropoff_fee+')':'')+'</option>';});
            html += '</select></div></div>';
            var selLoc = state.pickupLoc ? locations.find(function(l){return l.id===state.pickupLoc}) : null;
            if(selLoc && selLoc.requires_customer_address){
              html += '<div class="bw-field"><label>Pickup Address / Hotel Name *</label><input id="bw-ploc-details" value="'+escHtml(state.pickupLocDetails)+'" placeholder="e.g. Hotel Marriott, Room 302"></div>';
            }
          }
          html += '<div class="bw-actions"><div></div><button class="bw-btn" id="bw-next1">Search Available Vehicles →</button></div>';
          html += '</div>';
        }
        else if(state.step===2){
          html += '<div class="bw-card"><h2>🚗 Choose your vehicle</h2>';
          if(!state._cars||!state._cars.length){
            html+='<p style="color:#64748b;text-align:center;padding:24px">No vehicles available for the selected dates. Try different dates.</p>';
          } else {
            html+='<div class="bw-car-grid">';
            state._cars.forEach(function(v,idx){
              var img = v.image_url||'https://placehold.co/400x180/e2e8f0/64748b?text=No+Image';
              html+='<div class="bw-car'+(state.selectedCar&&state.selectedCar.id===v.id?' selected':'')+'" data-caridx="'+idx+'">'
                +'<img src="'+escHtml(img)+'" class="bw-car-img" loading="lazy"/>'
                +'<div class="bw-car-info"><div class="bw-car-name">'+escHtml(v.brand)+' '+escHtml(v.model)+(v.year?' <span style="color:#94a3b8;font-weight:400;font-size:.85rem">('+v.year+')</span>':'')+'</div>'
                +'<div class="bw-car-specs">'+(v.seats?'<span class="bw-car-spec">👤 '+v.seats+'</span>':'')+(v.transmission?'<span class="bw-car-spec">⚙️ '+escHtml(v.transmission)+'</span>':'')+(v.fuel_type?'<span class="bw-car-spec">⛽ '+escHtml(v.fuel_type)+'</span>':'')+'</div>'
                +'<div class="bw-car-price">'+currency+Number(v.daily_rate).toFixed(2)+' <span>/ day</span></div>'
                +(v.deposit_amount?'<div style="font-size:.8rem;color:#94a3b8;margin-top:4px">Deposit: '+currency+Number(v.deposit_amount).toFixed(2)+'</div>':'')
                +'</div></div>';
            });
            html+='</div>';
          }
          html += '<div class="bw-actions"><button class="bw-btn-outline" id="bw-back2">← Back</button><button class="bw-btn" id="bw-next2"'+(state.selectedCar?'':' disabled')+'>Choose Extras →</button></div>';
          html += '</div>';
        }
        else if(state.step===3){
          html += '<div class="bw-card">';
          if(extras.length>0){
            html+='<h2>✨ Optional Extras</h2>';
            extras.forEach(function(ex,idx){
              var sel = state.selectedExtras.indexOf(ex.id)!==-1;
              html+='<div class="bw-extra'+(sel?' selected':'')+'" data-extidx="'+idx+'">'
                +'<div class="bw-extra-check">'+(sel?'✓':'')+'</div>'
                +'<div class="bw-extra-info"><div class="bw-extra-name">'+escHtml(ex.name)+'</div>'
                +(ex.description?'<div class="bw-extra-desc">'+escHtml(ex.description)+'</div>':'')
                +'</div><div class="bw-extra-price">'+(ex.flat_fee?currency+Number(ex.flat_fee).toFixed(2):currency+Number(ex.daily_rate).toFixed(2)+'/day')+'</div></div>';
            });
            html+='<div style="height:20px"></div>';
          }
          html+='<h2>👤 Your Information</h2>';
          html+='<div class="bw-row"><div><label>First Name *</label><input id="bw-fn" value="'+escHtml(state.customer.first_name)+'" placeholder="John"></div><div><label>Last Name *</label><input id="bw-ln" value="'+escHtml(state.customer.last_name)+'" placeholder="Doe"></div></div>';
          html+='<div class="bw-row"><div><label>Email *</label><input type="email" id="bw-email" value="'+escHtml(state.customer.email)+'" placeholder="john@example.com"></div><div><label>Phone *</label><input type="tel" id="bw-phone" value="'+escHtml(state.customer.phone)+'" placeholder="+1 234 567 890"></div></div>';
          html+='<div class="bw-row"><div><label>Country</label><input id="bw-country" value="'+escHtml(state.customer.country||"")+'" placeholder="e.g. Netherlands"></div><div><label>City</label><input id="bw-city" value="'+escHtml(state.customer.city||"")+'" placeholder="Amsterdam"></div></div>';

          // Driver License section
          html+='<div style="border:1.5px solid #e8ecf1;border-radius:14px;padding:16px;margin:16px 0">';
          html+='<h3>🪪 Driver License</h3>';
          html+='<div class="bw-row"><div><label>License Number *</label><input id="bw-license" value="'+escHtml(state.customer.driver_license_number)+'" placeholder="e.g. 1234567890"></div><div><label>Expiry Date *</label><input type="date" id="bw-license-exp" value="'+escHtml(state.customer.driver_license_expiry)+'" min="'+today+'"></div></div>';
          html+='<div><label>License Photo</label>';
          if(state.licenseImageData){
            html+='<div class="bw-upload-preview"><img src="'+state.licenseImageData+'" /><button class="bw-upload-remove" id="bw-lic-remove">✕</button></div>';
          } else {
            html+='<label class="bw-upload-area" id="bw-lic-upload-label">📷 Upload a photo of your driver license<input type="file" accept="image/*" id="bw-lic-input" style="display:none"></label>';
          }
          html+='</div></div>';

          html+='<div class="bw-field"><label>Address</label><input id="bw-addr" value="'+escHtml(state.customer.address)+'" placeholder="Street address"></div>';
          html+='<div class="bw-field"><label>Notes</label><textarea id="bw-notes" rows="2" placeholder="Any special requests..."></textarea></div>';

          // Separate biller section
          html+='<div style="margin-top:12px;padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc">';
          html+='<label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:400;font-size:.9rem;margin-bottom:'+(state.hasSeparateBiller?'12px':'0')+'"><input type="checkbox" id="bw-sep-biller" style="width:18px;height:18px;accent-color:'+primaryColor+';cursor:pointer"'+(state.hasSeparateBiller?' checked':'')+' /> Bill to a different person / company</label>';
          if(state.hasSeparateBiller){
            html+='<div class="bw-row"><div><label>Biller Name</label><input id="bw-biller-name" value="'+escHtml(state.billerName)+'" placeholder="Company or person name"></div><div><label>Biller Email</label><input type="email" id="bw-biller-email" value="'+escHtml(state.billerEmail)+'" placeholder="billing@example.com"></div></div>';
            html+='<div class="bw-field"><label>Biller Address</label><input id="bw-biller-addr" value="'+escHtml(state.billerAddress)+'" placeholder="Billing address"></div>';
          }
          html+='</div>';

          // Terms checkbox
          html+='<div class="bw-terms"><label><input type="checkbox" id="bw-terms"'+(state.termsAccepted?' checked':'')+' /> I agree to the Terms and Conditions and confirm that the information provided is correct. *</label></div>';

          // Summary
          var days = Math.max(1,Math.ceil((new Date(state.returnD)-new Date(state.pickup))/86400000));
          var subtotal = days * (state.selectedCar?state.selectedCar.daily_rate:0);
          var extrasTotal = 0;
          state.selectedExtras.forEach(function(eid){
            var ex = extras.find(function(e){return e.id===eid});
            if(ex) extrasTotal += ex.flat_fee ? Number(ex.flat_fee) : Number(ex.daily_rate)*days;
          });
          var ratesIncludeTax = (settings.settings && settings.settings.rates_include_tax) === 'true';
          var taxable = subtotal+extrasTotal;
          var tax = 0, total = taxable;
          if(taxRate>0){
            if(ratesIncludeTax){ tax = taxable - (taxable/(1+taxRate/100)); total = taxable; }
            else { tax = taxable*taxRate/100; total = taxable+tax; }
          }
          html+='<div class="bw-summary" style="margin-top:20px">';
          html+='<div class="bw-summary-row"><span>'+escHtml((state.selectedCar?state.selectedCar.brand+' '+state.selectedCar.model:''))+' × '+days+' day'+(days>1?'s':'')+'</span><span>'+currency+subtotal.toFixed(2)+'</span></div>';
          if(extrasTotal>0) html+='<div class="bw-summary-row"><span>Extras</span><span>'+currency+extrasTotal.toFixed(2)+'</span></div>';
          if(tax>0) html+='<div class="bw-summary-row"><span>'+(ratesIncludeTax?'Incl. tax':'Tax')+' ('+taxRate+'%)</span><span>'+currency+tax.toFixed(2)+'</span></div>';
          html+='<div class="bw-summary-total"><span>Total</span><span>'+currency+total.toFixed(2)+'</span></div>';
          html+='</div>';

          html += '<div class="bw-actions"><button class="bw-btn-outline" id="bw-back3">← Back</button><button class="bw-btn" id="bw-book">Confirm Booking ✓</button></div>';
          html += '</div>';
        }
        else if(state.step===4){
          html+='<div class="bw-card"><div class="bw-success">';
          html+='<div class="bw-success-icon">✅</div>';
          html+='<h2>Booking Confirmed!</h2>';
          html+='<p style="color:#64748b;margin-bottom:8px">Your reservation has been created successfully.</p>';
          html+='<div class="bw-ref">'+escHtml(state._result.reservation_number||'')+'</div>';
          html+='<p style="font-size:.95rem;color:#64748b">Total: '+currency+Number(state._result.total_amount||0).toFixed(2)+'</p>';
          html+='<p style="font-size:.85rem;color:#94a3b8;margin-top:8px">A confirmation has been sent to your email.</p>';
          html+='</div></div>';
        }

        html += '</div>';
        el.innerHTML = html;

        // Bind events
        if(state.step===1){
          var nextBtn = el.querySelector('#bw-next1');
          var pickupInput = el.querySelector('#bw-pickup');
          var returnInput = el.querySelector('#bw-return');
          if(pickupInput) pickupInput.addEventListener('change',function(){ if(returnInput){ returnInput.min=pickupInput.value; if(returnInput.value<pickupInput.value) returnInput.value=pickupInput.value; }});
          var plocSel = el.querySelector('#bw-ploc');
          if(plocSel) plocSel.addEventListener('change',function(){
            state.pickup = pickupInput ? pickupInput.value : state.pickup;
            state.returnD = returnInput ? returnInput.value : state.returnD;
            state.pickupTime = el.querySelector('#bw-pickuptime').value;
            state.returnTime = el.querySelector('#bw-returntime').value;
            state.pickupLoc = plocSel.value;
            var rloc = el.querySelector('#bw-rloc'); if(rloc) state.returnLoc = rloc.value;
            var plocDet = el.querySelector('#bw-ploc-details'); if(plocDet) state.pickupLocDetails = plocDet.value;
            render();
          });
          if(nextBtn) nextBtn.addEventListener('click',function(){
            state.pickup = pickupInput.value;
            state.returnD = returnInput.value;
            state.pickupTime = el.querySelector('#bw-pickuptime').value;
            state.returnTime = el.querySelector('#bw-returntime').value;
            var ploc = el.querySelector('#bw-ploc'); if(ploc) state.pickupLoc = ploc.value;
            var rloc = el.querySelector('#bw-rloc'); if(rloc) state.returnLoc = rloc.value;
            var plocDet = el.querySelector('#bw-ploc-details'); if(plocDet) state.pickupLocDetails = plocDet.value;
            if(state.pickupLoc){
              var reqLoc = locations.find(function(l){return l.id===state.pickupLoc});
              if(reqLoc && reqLoc.requires_customer_address && !state.pickupLocDetails.trim()){
                state._error='Please enter your pickup address/hotel name.';render();return;
              }
            }
            if(!state.pickup||!state.returnD){state._error='Please select pickup and return dates.';render();return;}
            if(state.returnD<state.pickup){state._error='Return date must be after pickup date.';render();return;}
            state._error='';
            nextBtn.disabled=true;nextBtn.textContent='Searching...';
            fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_vehicles',tenant_slug:slug,pickup_date:state.pickup+'T'+state.pickupTime+':00',return_date:state.returnD+'T'+state.returnTime+':00'})})
            .then(function(r){return r.json()}).then(function(d){
              state._cars=d.vehicles||[];state.step=2;render();
            }).catch(function(){state._error='Failed to fetch vehicles. Please try again.';render();});
          });
        }
        else if(state.step===2){
          el.querySelectorAll('.bw-car').forEach(function(c){
            c.addEventListener('click',function(){
              var idx=parseInt(c.getAttribute('data-caridx'));
              state.selectedCar=state._cars[idx];
              render();
            });
          });
          var next2=el.querySelector('#bw-next2');if(next2)next2.addEventListener('click',function(){if(state.selectedCar){state.step=3;state._error='';render();}});
          var backBtn=el.querySelector('#bw-back2');if(backBtn)backBtn.addEventListener('click',function(){state.step=1;state._error='';render();});
        }
        else if(state.step===3){
          function saveForm(){
            var fn=el.querySelector('#bw-fn');if(fn)state.customer.first_name=fn.value;
            var ln=el.querySelector('#bw-ln');if(ln)state.customer.last_name=ln.value;
            var em=el.querySelector('#bw-email');if(em)state.customer.email=em.value;
            var ph=el.querySelector('#bw-phone');if(ph)state.customer.phone=ph.value;
            var lic=el.querySelector('#bw-license');if(lic)state.customer.driver_license_number=lic.value;
            var licExp=el.querySelector('#bw-license-exp');if(licExp)state.customer.driver_license_expiry=licExp.value;
            var co=el.querySelector('#bw-country');if(co)state.customer.country=co.value;
            var ad=el.querySelector('#bw-addr');if(ad)state.customer.address=ad.value;
            var ci=el.querySelector('#bw-city');if(ci)state.customer.city=ci.value;
            var terms=el.querySelector('#bw-terms');if(terms)state.termsAccepted=terms.checked;
            var sepBiller=el.querySelector('#bw-sep-biller');if(sepBiller)state.hasSeparateBiller=sepBiller.checked;
            var bn=el.querySelector('#bw-biller-name');if(bn)state.billerName=bn.value;
            var be=el.querySelector('#bw-biller-email');if(be)state.billerEmail=be.value;
            var ba=el.querySelector('#bw-biller-addr');if(ba)state.billerAddress=ba.value;
          }
          // Biller toggle re-render
          var sepBillerCb=el.querySelector('#bw-sep-biller');
          if(sepBillerCb) sepBillerCb.addEventListener('change',function(){saveForm();render();});
          el.querySelectorAll('.bw-extra').forEach(function(e){
            e.addEventListener('click',function(){
              var idx=parseInt(e.getAttribute('data-extidx'));
              var eid=extras[idx].id;
              var i=state.selectedExtras.indexOf(eid);
              if(i===-1) state.selectedExtras.push(eid); else state.selectedExtras.splice(i,1);
              saveForm();render();
            });
          });
          var licInput=el.querySelector('#bw-lic-input');
          if(licInput) licInput.addEventListener('change',function(ev){
            var file=ev.target.files[0];
            if(!file) return;
            if(file.size>10*1024*1024){state._error='Image too large (max 10MB).';saveForm();render();return;}
            state.licenseFileName=file.name;
            var reader=new FileReader();
            reader.onload=function(e){state.licenseImageData=e.target.result;saveForm();render();};
            reader.readAsDataURL(file);
          });
          var licRemove=el.querySelector('#bw-lic-remove');
          if(licRemove) licRemove.addEventListener('click',function(){state.licenseImageData=null;state.licenseFileName=null;saveForm();render();});
          var bookBtn=el.querySelector('#bw-book');
          if(bookBtn)bookBtn.addEventListener('click',function(){
            saveForm();
            if(!state.customer.first_name||!state.customer.last_name||!state.customer.email||!state.customer.phone||!state.customer.driver_license_number||!state.customer.driver_license_expiry){state._error='Please fill in all required fields (*).';render();return;}
            if(state.customer.driver_license_expiry<=today){state._error='License expiry must be in the future.';render();return;}
            if(!state.termsAccepted){state._error='Please accept the Terms and Conditions.';render();return;}
            state._error='';
            bookBtn.disabled=true;bookBtn.textContent='Creating booking...';
            var payload = {
              action:'create_booking',tenant_slug:slug,car_model_id:state.selectedCar.id,
              pickup_date:state.pickup+'T'+state.pickupTime+':00',
              return_date:state.returnD+'T'+state.returnTime+':00',
              customer:state.customer,
              extras:state.selectedExtras.length?state.selectedExtras:undefined,
              has_separate_biller:state.hasSeparateBiller,
              biller_name:state.hasSeparateBiller?state.billerName:undefined,
              biller_email:state.hasSeparateBiller?state.billerEmail:undefined,
              biller_address:state.hasSeparateBiller?state.billerAddress:undefined
            };
            if(state.pickupLoc) payload.pickup_location_id=state.pickupLoc;
            if(state.returnLoc) payload.return_location_id=state.returnLoc;
            if(state.pickupLocDetails) payload.pickup_location_details=state.pickupLocDetails;
            fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
            .then(function(r){return r.json()}).then(function(d){
              if(!d.success){state._error=d.error||'Booking failed. Please try again.';render();return;}
              if(state.licenseImageData && d.client_id){
                fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'upload_license_image',tenant_slug:slug,client_id:d.client_id,image_data:state.licenseImageData,file_name:state.licenseFileName||'license.jpg'})})
                .then(function(r2){return r2.json()}).then(function(d2){if(!d2.success)console.error('License upload failed:',d2.error);}).catch(function(e){console.error('License upload error:',e);});
              }
              state._result=d;state.step=4;render();
            }).catch(function(){state._error='Network error. Please try again.';render();});
          });
          var backBtn=el.querySelector('#bw-back3');if(backBtn)backBtn.addEventListener('click',function(){
            saveForm();state.step=2;state._error='';render();
          });
        }
      }
      render();
    }).catch(function(err){el.innerHTML='<p style="color:red">Failed to load booking widget</p>';});
  }

  } // end init

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();`;

  return new Response(script, {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      ...corsHeaders,
    },
  });
}

// ─── IFRAME WIDGET (standalone HTML page for WordPress/any site builder) ──────
async function handleWidget(supabase: any, tenantId: string, body: any) {
  const widgetType = sanitize(body.widget || "hero", 20);
  const tenantSlug = sanitize(body.tenant_slug, 100);
  const apiBase = Deno.env.get("SUPABASE_URL") + "/functions/v1/booking-api";

  const { data: tenantInfo } = await supabase
    .from("tenants")
    .select("name, primary_color, secondary_color, logo_url, slug, custom_domain")
    .eq("id", tenantId)
    .maybeSingle();

  const { data: settingsRows } = await supabase
    .from("business_settings")
    .select("key, value")
    .eq("tenant_id", tenantId)
    .eq("is_public", true);

  const settings: Record<string, string> = {};
  for (const s of (settingsRows || [])) settings[s.key] = s.value;

  const primaryColor = settings.widget_primary_color || tenantInfo?.primary_color || "#3B82F6";
  const secondaryColor = settings.widget_secondary_color || "#f8fafc";
  const textColor = settings.widget_text_color || "#1e293b";
  const borderRadius = settings.widget_border_radius || "12";
  const fontFamily = settings.widget_font_family && settings.widget_font_family !== "system" ? settings.widget_font_family : "";
  const btnStyle = settings.widget_button_style || "rounded";
  const currencyMap: Record<string,string> = {"EUR":"€","USD":"$","GBP":"£","XCG":"cg","ANG":"ƒ","AWG":"ƒ"};
  const currency = settings.currency_symbol || currencyMap[settings.currency || "EUR"] || "€";

  // Contrast helper: returns "#fff" or "#1e293b" based on luminance of hex color
  function contrastText(hex: string): string {
    const h = hex.replace("#", "");
    const r = parseInt(h.length === 3 ? h[0]+h[0] : h.substring(0,2), 16);
    const g = parseInt(h.length === 3 ? h[1]+h[1] : h.substring(2,4), 16);
    const b = parseInt(h.length === 3 ? h[2]+h[2] : h.substring(4,6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.55 ? "#1e293b" : "#ffffff";
  }
  const primaryTextColor = contrastText(primaryColor);
  const secondaryTextColor = contrastText(secondaryColor);

  // No external redirects — widgets stay self-contained inside the iframe

  const fontStack = fontFamily
    ? `'${fontFamily}',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif`
    : `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif`;
  const btnRadius = btnStyle === "pill" ? "9999px" : btnStyle === "square" ? "4px" : `${borderRadius}px`;

  const fontImport = fontFamily
    ? `<link href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontFamily)}:wght@400;600;700;800&display=swap" rel="stylesheet">`
    : "";

  const resizeScript = `<script>
function _sfR(){window.parent.postMessage({type:'sf-resize',height:document.body.scrollHeight},'*');}
new ResizeObserver(_sfR).observe(document.body);setTimeout(_sfR,100);
</script>`;

  const esc = (s: string) => (s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const head = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${fontImport}`;
  const bodyStart = `</head><body style="margin:0;padding:0;font-family:${fontStack};color:${textColor};background:transparent">`;
  const foot = `${resizeScript}</body></html>`;

  function htmlResponse(html: string) {
    const headers = new Headers();
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.set("Cache-Control", "public, max-age=60");
    headers.set("X-Content-Type-Options", "nosniff");
    for (const [k, v] of Object.entries(corsHeaders)) {
      headers.set(k, v);
    }
    return new Response(html, { status: 200, headers });
  }

  if (widgetType === "hero") {
    const { data: locations } = await supabase
      .from("pickup_locations").select("id, name").eq("tenant_id", tenantId).eq("is_active", true);
    const today = new Date().toISOString().split("T")[0];
    let timeOpts = "";
    for (let h = 0; h < 24; h++) for (let m = 0; m < 2; m++) {
      const t = String(h).padStart(2,"0")+":"+(m===0?"00":"30");
      timeOpts += `<option value="${t}"${t==="09:00"?" selected":""}>${t}</option>`;
    }
    const rtOpts = timeOpts.replace(' selected','').replace('value="18:00"','value="18:00" selected');
    let locOpts = '<option value="">Select location...</option>';
    for (const l of (locations||[])) locOpts += `<option value="${l.id}">${esc(l.name)}</option>`;

    return htmlResponse(`${head}
<style>*{box-sizing:border-box}
.sfh{background:#fff;border-radius:${borderRadius}px;box-shadow:0 4px 24px rgba(0,0,0,.08);padding:20px 24px}
.sfh-row{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap}
.sfh-field{flex:1;min-width:140px}
.sfh-field label{display:block;font-size:.78rem;font-weight:600;margin-bottom:4px;text-transform:uppercase;letter-spacing:.5px;opacity:.7}
.sfh-field input,.sfh-field select{width:100%;padding:10px 12px;border:1.5px solid #e2e8f0;border-radius:${borderRadius}px;font-size:.95rem;background:${secondaryColor};color:${secondaryTextColor};outline:none;font-family:inherit;-webkit-appearance:none;appearance:none}
.sfh-field input:focus,.sfh-field select:focus{border-color:${primaryColor}}
.sfh-btn{padding:12px 28px;background:${primaryColor};color:${primaryTextColor};border:none;border-radius:${btnRadius};font-size:.95rem;font-weight:700;cursor:pointer;white-space:nowrap;min-width:140px;font-family:inherit}
.sfh-btn:hover{opacity:.88}
@media(max-width:768px){.sfh-row{flex-direction:column}.sfh-field{min-width:100%}.sfh-btn{width:100%}}
</style>${bodyStart}
<div class="sfh"><div class="sfh-row">
<div class="sfh-field"><label>Pickup Date</label><input type="date" id="pd" min="${today}"></div>
<div class="sfh-field"><label>Pickup Time</label><select id="pt">${timeOpts}</select></div>
<div class="sfh-field"><label>Return Date</label><input type="date" id="rd" min="${today}"></div>
<div class="sfh-field"><label>Return Time</label><select id="rt">${rtOpts}</select></div>
${(locations||[]).length>0?`<div class="sfh-field"><label>Location</label><select id="loc">${locOpts}</select></div>`:""}
<div><button class="sfh-btn" id="sb">🔍 Search Cars</button></div>
</div></div>
<script>
var pd=document.getElementById('pd'),rd=document.getElementById('rd');
pd.addEventListener('change',function(){rd.min=pd.value;if(rd.value&&rd.value<pd.value)rd.value=pd.value;});
document.getElementById('sb').addEventListener('click',function(){
if(!pd.value||!rd.value){alert('Please select pickup and return dates.');return;}
if(rd.value<pd.value){alert('Return date must be after pickup date.');return;}
var q='?pickup='+pd.value+'&return='+rd.value+'&pt='+document.getElementById('pt').value+'&rt='+document.getElementById('rt').value;
var loc=document.getElementById('loc');if(loc&&loc.value)q+='&location='+loc.value;
window.parent.postMessage({type:'sf-search',pickup:pd.value,returnDate:rd.value,pickupTime:document.getElementById('pt').value,returnTime:document.getElementById('rt').value,location:(loc&&loc.value)||''},'*');
});
</script>${foot}`);
  }

  if (widgetType === "vehicles") {
    const { data: carModels } = await supabase
      .from("car_models")
      .select("id, brand, model, category, daily_rate, seats, transmission, fuel_type, features, image_url, deposit_amount, year")
      .eq("tenant_id", tenantId)
      .eq("is_placeholder", false);
    const vehicles = carModels || [];

    // Extract unique filter values
    const categories = ([...new Set(vehicles.map((v: any) => v.category).filter(Boolean))] as string[]).sort();
    const transmissions = ([...new Set(vehicles.map((v: any) => v.transmission).filter(Boolean))] as string[]).sort();
    const fuelTypes = ([...new Set(vehicles.map((v: any) => v.fuel_type).filter(Boolean))] as string[]).sort();

    const filterBarHtml = (categories.length > 0 || transmissions.length > 0 || fuelTypes.length > 0) ? `
<div class="sfv-filters">
  ${categories.length > 0 ? `<select id="sfv-cat" onchange="sfvFilter()"><option value="">All Categories</option>${categories.map((c: string) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>` : ""}
  ${transmissions.length > 0 ? `<select id="sfv-trans" onchange="sfvFilter()"><option value="">All Transmissions</option>${transmissions.map((t: string) => `<option value="${esc(t)}">${esc(t)}</option>`).join("")}</select>` : ""}
  ${fuelTypes.length > 0 ? `<select id="sfv-fuel" onchange="sfvFilter()"><option value="">All Fuel Types</option>${fuelTypes.map((f: string) => `<option value="${esc(f)}">${esc(f)}</option>`).join("")}</select>` : ""}
  <select id="sfv-sort" onchange="sfvFilter()"><option value="">Sort by</option><option value="price-asc">Price: Low → High</option><option value="price-desc">Price: High → Low</option><option value="name-asc">Name: A → Z</option></select>
</div>` : "";

    return htmlResponse(`${head}
<style>*{box-sizing:border-box}
.sfv-filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;padding:4px 0}
.sfv-filters select{padding:8px 12px;border:1.5px solid #e2e8f0;border-radius:${borderRadius}px;font-size:.85rem;background:#fff;color:#1e293b;outline:none;font-family:inherit;cursor:pointer;min-width:140px;-webkit-appearance:none;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center;padding-right:30px}
.sfv-filters select:focus{border-color:${primaryColor}}
.sfv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:24px;padding:8px 0}
.sfv-card{background:#fff;border-radius:${borderRadius}px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.1);transition:box-shadow .2s,transform .2s}
.sfv-card:hover{box-shadow:0 10px 25px rgba(0,0,0,.1);transform:translateY(-2px)}
.sfv-card.hidden{display:none}
.sfv-img{width:100%;height:200px;object-fit:cover;background:${secondaryColor}}
.sfv-info{padding:16px}
.sfv-name{font-size:1.2rem;font-weight:700;margin:0 0 8px}
.sfv-year{font-weight:400;color:#64748b;font-size:.9rem}
.sfv-specs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.sfv-spec{font-size:.85rem;background:${secondaryColor};color:${secondaryTextColor};padding:3px 8px;border-radius:6px;opacity:.8}
.sfv-price{font-size:1.4rem;font-weight:800;color:${primaryColor}}
.sfv-per{font-size:.9rem;color:#64748b}
.sfv-deposit{font-size:.8rem;color:#94a3b8;margin:4px 0 12px}
.sfv-btn{display:block;text-align:center;background:${primaryColor};color:${primaryTextColor};padding:10px 16px;border-radius:${btnRadius};text-decoration:none;font-weight:600;font-size:.95rem;border:none;cursor:pointer;width:100%;font-family:inherit}
.sfv-btn:hover{opacity:.9}
.sfv-count{font-size:.85rem;color:#94a3b8;margin-bottom:4px}
.sfv-no-results{text-align:center;padding:40px 20px;color:#94a3b8;font-size:1rem;display:none}
@media(max-width:640px){.sfv-grid{grid-template-columns:1fr;gap:16px}.sfv-filters{flex-direction:column}.sfv-filters select{width:100%}}
</style>${bodyStart}
${filterBarHtml}
<div class="sfv-count" id="sfv-count">${vehicles.length} vehicle${vehicles.length!==1?"s":""} available</div>
<div class="sfv-grid" id="sfv-grid">${vehicles.map((v: any) => {
  const img = v.image_url || "https://placehold.co/400x250/e2e8f0/64748b?text=No+Image";
  return `<div class="sfv-card" data-cat="${esc(v.category||"")}" data-trans="${esc(v.transmission||"")}" data-fuel="${esc(v.fuel_type||"")}" data-price="${v.daily_rate}" data-name="${esc(v.brand+" "+v.model)}"><img src="${esc(img)}" alt="${esc(v.brand+" "+v.model)}" class="sfv-img" loading="lazy"/><div class="sfv-info"><h3 class="sfv-name">${esc(v.brand)} ${esc(v.model)}${v.year?` <span class="sfv-year">(${v.year})</span>`:""}</h3><div class="sfv-specs">${v.seats?`<span class="sfv-spec">👤 ${v.seats} seats</span>`:""}${v.transmission?`<span class="sfv-spec">⚙️ ${esc(v.transmission)}</span>`:""}${v.fuel_type?`<span class="sfv-spec">⛽ ${esc(v.fuel_type)}</span>`:""}</div><div><span class="sfv-price">${esc(currency)}${Number(v.daily_rate).toFixed(2)}</span> <span class="sfv-per">/ day</span></div>${v.deposit_amount?`<div class="sfv-deposit">Deposit: ${esc(currency)}${Number(v.deposit_amount).toFixed(2)}</div>`:""}<button class="sfv-btn" onclick="window.parent.postMessage({type:'sf-book',carModelId:'${v.id}'},'*')">Book Now</button></div></div>`;
}).join("")}</div>
<div class="sfv-no-results" id="sfv-empty">No vehicles match your filters.</div>
<script>
function sfvFilter(){
  var cat=document.getElementById('sfv-cat'),trans=document.getElementById('sfv-trans'),fuel=document.getElementById('sfv-fuel'),sort=document.getElementById('sfv-sort');
  var fc=cat?cat.value:'',ft=trans?trans.value:'',ff=fuel?fuel.value:'',fs=sort?sort.value:'';
  var cards=Array.from(document.querySelectorAll('.sfv-card'));
  var visible=0;
  cards.forEach(function(c){
    var show=true;
    if(fc&&c.getAttribute('data-cat')!==fc)show=false;
    if(ft&&c.getAttribute('data-trans')!==ft)show=false;
    if(ff&&c.getAttribute('data-fuel')!==ff)show=false;
    if(show){c.classList.remove('hidden');visible++;}else{c.classList.add('hidden');}
  });
  // Sort visible cards
  if(fs){
    var grid=document.getElementById('sfv-grid');
    var sorted=cards.filter(function(c){return !c.classList.contains('hidden');});
    var hidden=cards.filter(function(c){return c.classList.contains('hidden');});
    sorted.sort(function(a,b){
      if(fs==='price-asc')return parseFloat(a.getAttribute('data-price'))-parseFloat(b.getAttribute('data-price'));
      if(fs==='price-desc')return parseFloat(b.getAttribute('data-price'))-parseFloat(a.getAttribute('data-price'));
      if(fs==='name-asc')return a.getAttribute('data-name').localeCompare(b.getAttribute('data-name'));
      return 0;
    });
    sorted.concat(hidden).forEach(function(c){grid.appendChild(c);});
  }
  document.getElementById('sfv-count').textContent=visible+' vehicle'+(visible!==1?'s':'')+' available';
  document.getElementById('sfv-empty').style.display=visible===0?'block':'none';
  if(typeof _sfR==='function')_sfR();
}
var _API='${apiBase}';
var _SLG='${tenantSlug}';
var _CUR='${currency}';
var _PC='${primaryColor}';
var _searchCtx={pickupDate:'',returnDate:'',pickupTime:'',returnTime:'',pickupLocationId:''};
window.addEventListener('message',function(ev){
  if(!ev.data||ev.data.type!=='sf-search')return;
  var pu=ev.data.pickup,re=ev.data.returnDate,pt=ev.data.pickupTime||'',rt=ev.data.returnTime||'';
  if(!pu||!re)return;
  _searchCtx={pickupDate:pu,returnDate:re,pickupTime:pt,returnTime:rt,pickupLocationId:ev.data.pickupLocationId||''};
  var pdt=pu+(pt?'T'+pt:''),rdt=re+(rt?'T'+rt:'');
  document.getElementById('sfv-count').textContent='Searching...';
  document.getElementById('sfv-grid').innerHTML='<div style="text-align:center;padding:40px;color:#94a3b8;grid-column:1/-1">Checking availability...</div>';
  document.getElementById('sfv-empty').style.display='none';
  fetch(_API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_vehicles',tenant_slug:_SLG,pickup_date:pdt,return_date:rdt})})
  .then(function(r){return r.json()})
  .then(function(d){
    var vs=d.vehicles||[];
    var g=document.getElementById('sfv-grid');
    g.innerHTML=vs.map(function(v){
      var im=v.image_url||'';
      var n=(v.brand||'')+' '+(v.model||'');
      return '<div class="sfv-card" data-cat="'+(v.category||'')+'" data-trans="'+(v.transmission||'')+'" data-fuel="'+(v.fuel_type||'')+'" data-price="'+v.daily_rate+'" data-name="'+n.trim()+'">'
        +'<img src="'+im+'" alt="'+n.trim()+'" class="sfv-img" loading="lazy"/>'
        +'<div class="sfv-info"><h3 class="sfv-name">'+n.trim()+(v.year?' <span class="sfv-year">('+v.year+')</span>':'')+'</h3>'
        +'<div class="sfv-specs">'+(v.seats?'<span class="sfv-spec">\\u{1F464} '+v.seats+' seats</span>':'')+(v.transmission?'<span class="sfv-spec">\\u2699\\uFE0F '+v.transmission+'</span>':'')+(v.fuel_type?'<span class="sfv-spec">\\u26FD '+v.fuel_type+'</span>':'')+'</div>'
        +'<div><span class="sfv-price">'+_CUR+Number(v.daily_rate).toFixed(2)+'</span> <span class="sfv-per">/ day</span></div>'
        +(v.deposit_amount?'<div class="sfv-deposit">Deposit: '+_CUR+Number(v.deposit_amount).toFixed(2)+'</div>':'')
        +"<button class=\\"sfv-btn\\" onclick=\\"window.parent.postMessage({type:'sf-book',carModelId:'"+v.id+"',pickupDate:'"+_searchCtx.pickupDate+"',returnDate:'"+_searchCtx.returnDate+"',pickupTime:'"+_searchCtx.pickupTime+"',returnTime:'"+_searchCtx.returnTime+"',pickupLocationId:'"+_searchCtx.pickupLocationId+"'},'*')\\">Book Now</button>"
        +'</div></div>';
    }).join('');
    document.getElementById('sfv-count').textContent=vs.length+' vehicle'+(vs.length!==1?'s':'')+' available';
    document.getElementById('sfv-empty').style.display=vs.length===0?'block':'none';
    sfvFilter();
    if(typeof _sfR==='function')_sfR();
  })
  .catch(function(){
    document.getElementById('sfv-grid').innerHTML='';
    document.getElementById('sfv-count').textContent='Error loading vehicles';
    if(typeof _sfR==='function')_sfR();
  });
});
</script>${foot}`);
  }

  if (widgetType === "booking") {
    return htmlResponse(`${head}
<style>*{box-sizing:border-box}
.sf-cta{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:300px;gap:16px;text-align:center;padding:40px 20px}
.sf-cta h2{font-size:1.5rem;font-weight:700;margin:0}
.sf-cta p{color:#64748b;margin:0;max-width:400px}
.sf-cta-btn{display:inline-block;background:${primaryColor};color:${primaryTextColor};padding:14px 36px;border-radius:${btnRadius};text-decoration:none;font-weight:700;font-size:1.1rem}
.sf-cta-btn:hover{opacity:.88}
</style>${bodyStart}
<div class="sf-cta">
${tenantInfo?.logo_url?`<img src="${esc(tenantInfo.logo_url)}" alt="${esc(tenantInfo?.name||"")}" style="height:48px;margin-bottom:8px">`:""}
<h2>Book Your Rental</h2>
<p>Browse our fleet, choose your dates, and reserve your vehicle in minutes.</p>
<button class="sf-cta-btn" onclick="window.parent.postMessage({type:'sf-book'},'*')">Start Booking →</button>
</div>${foot}`);
  }

  return new Response(`<!DOCTYPE html><html><body style="margin:0;padding:20px;font-family:sans-serif;color:red">Unknown widget type: ${esc(widgetType)}. Use: hero, vehicles, or booking</body></html>`, {
    status: 400, headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders },
  });
}
