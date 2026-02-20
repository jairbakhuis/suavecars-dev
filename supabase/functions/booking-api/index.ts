import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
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

serve(async (req) => {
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
    if (tenantIdParam) {
      const { data: tenant } = await supabase
        .from("tenants")
        .select("id")
        .eq("id", tenantIdParam)
        .maybeSingle();
      if (!tenant) return errorResponse("Tenant not found", 404);
      tenantId = tenant.id;
    } else {
      const { data: tenant } = await supabase
        .from("tenants")
        .select("id")
        .eq("slug", tenantSlug)
        .maybeSingle();
      if (!tenant) return errorResponse("Tenant not found", 404);
      tenantId = tenant.id;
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
      default:
        return errorResponse(`Unknown action: '${action}'. Valid actions: get_vehicles, get_vehicle, check_availability, get_extras, get_locations, get_settings, create_booking, get_booking, modify_booking, cancel_booking, get_vehicles_widget, get_booking_widget, get_embed_script, upload_license_image`);
    }
  } catch (err: any) {
    console.error("Booking API error:", err);
    return errorResponse("An unexpected error occurred", 500);
  }
});

// ─── ACTION HANDLERS ──────────────────────────────────────────

async function handleGetVehicles(supabase: any, tenantId: string, body: any) {
  const pickupDate = body.pickup_date;
  const returnDate = body.return_date;
  const category = body.category;

  let query = supabase
    .from("car_models")
    .select("id, brand, model, category, daily_rate, weekly_rate, monthly_rate, seats, transmission, fuel_type, features, image_url, deposit_amount, year")
    .eq("tenant_id", tenantId);

  if (category) {
    query = query.eq("category", category);
  }

  const { data: carModels, error } = await query;
  if (error) return errorResponse("Failed to fetch vehicles", 500);

  // If dates provided, filter out unavailable models
  if (pickupDate && returnDate) {
    const { data: reservations } = await supabase
      .from("reservations")
      .select("vehicle_id, vehicles!inner(car_model_id)")
      .eq("vehicles.tenant_id", tenantId)
      .not("status", "in", '("cancelled","completed")')
      .lte("start_date", returnDate)
      .gte("end_date", pickupDate);

    // Get all vehicles per model
    const { data: allVehicles } = await supabase
      .from("vehicles")
      .select("id, car_model_id")
      .eq("tenant_id", tenantId)
      .neq("status", "maintenance");

    // Calculate available count per model
    const bookedVehicleIds = new Set((reservations || []).map((r: any) => r.vehicle_id));
    const modelAvailability = new Map<string, number>();
    for (const v of (allVehicles || [])) {
      if (!bookedVehicleIds.has(v.id)) {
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

  if (vehicle_id) {
    const { data: conflicts } = await supabase
      .from("reservations")
      .select("id")
      .eq("vehicle_id", vehicle_id)
      .not("status", "in", '("cancelled","completed")')
      .lte("start_date", return_date)
      .gte("end_date", pickup_date);

    return jsonResponse({ success: true, available: !(conflicts && conflicts.length > 0), vehicle_id });
  }

  // Check by car_model_id
  const { data: vehicles } = await supabase
    .from("vehicles")
    .select("id")
    .eq("car_model_id", car_model_id)
    .eq("tenant_id", tenantId)
    .neq("status", "maintenance");

  const vehicleIds = (vehicles || []).map((v: any) => v.id);
  if (vehicleIds.length === 0) return jsonResponse({ success: true, available: false, available_count: 0, car_model_id });

  const { data: conflicts } = await supabase
    .from("reservations")
    .select("vehicle_id")
    .in("vehicle_id", vehicleIds)
    .not("status", "in", '("cancelled","completed")')
    .lte("start_date", return_date)
    .gte("end_date", pickup_date);

  const bookedIds = new Set((conflicts || []).map((r: any) => r.vehicle_id));
  const availableCount = vehicleIds.filter((id: string) => !bookedIds.has(id)).length;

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

  const startDate = new Date(pickup_date);
  const endDate = new Date(return_date);
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) return errorResponse("Invalid date format");
  if (endDate <= startDate) return errorResponse("return_date must be after pickup_date");

  // Resolve which vehicle to assign
  let assignedVehicleId = vehicle_id;

  if (!assignedVehicleId && car_model_id) {
    // Auto-assign an available vehicle from the model
    const { data: vehicles } = await supabase
      .from("vehicles")
      .select("id")
      .eq("car_model_id", car_model_id)
      .eq("tenant_id", tenantId)
      .neq("status", "maintenance");

    const vehicleIds = (vehicles || []).map((v: any) => v.id);
    if (vehicleIds.length === 0) return errorResponse("No vehicles available for this model", 409);

    const { data: conflicts } = await supabase
      .from("reservations")
      .select("vehicle_id")
      .in("vehicle_id", vehicleIds)
      .not("status", "in", '("cancelled","completed")')
      .lte("start_date", return_date)
      .gte("end_date", pickup_date);

    const bookedIds = new Set((conflicts || []).map((r: any) => r.vehicle_id));
    const available = vehicleIds.filter((id: string) => !bookedIds.has(id));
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

  // Check availability for the specific vehicle
  const { data: conflicts } = await supabase
    .from("reservations")
    .select("id")
    .eq("vehicle_id", assignedVehicleId)
    .not("status", "in", '("cancelled","completed")')
    .lte("start_date", return_date)
    .gte("end_date", pickup_date);

  if (conflicts && conflicts.length > 0) return errorResponse("Vehicle is not available for the selected dates", 409);

  const carModel = vehicle.car_models;
  const days = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));

  // Calculate daily rate with seasonal pricing
  let dailyRate = carModel.daily_rate || 0;

  // Check for weekly/monthly rates
  if (days >= 30 && carModel.monthly_rate) {
    dailyRate = carModel.monthly_rate / 30;
  } else if (days >= 7 && carModel.weekly_rate) {
    dailyRate = carModel.weekly_rate / 7;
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

  const subtotal = rentalSubtotal + extrasTotal + pickupFee + dropoffFee;

  // Tax
  const { data: taxSetting } = await supabase
    .from("business_settings").select("value")
    .eq("key", "tax_rate").eq("tenant_id", tenantId).maybeSingle();
  const taxRate = parseFloat(taxSetting?.value || "0");
  const taxAmount = taxRate > 0 ? subtotal * (taxRate / 100) : 0;
  const totalAmount = subtotal + taxAmount;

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

  const { data: taxSetting } = await supabase
    .from("business_settings").select("value")
    .eq("key", "tax_rate").eq("tenant_id", tenantId).maybeSingle();
  const taxRate = parseFloat(taxSetting?.value || "0");
  const taxAmount = taxRate > 0 ? newSubtotal * (taxRate / 100) : 0;
  const newTotal = newSubtotal + taxAmount;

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

  const { data: urlData } = supabase.storage.from("driver-license-images").getPublicUrl(path);
  const publicUrl = urlData?.publicUrl || "";

  await supabase.from("clients").update({ driver_license_image_url: publicUrl }).eq("id", clientId);

  return jsonResponse({ success: true, url: publicUrl });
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
    .select("id, brand, model, category, daily_rate, weekly_rate, monthly_rate, seats, transmission, fuel_type, features, image_url, deposit_amount, year")
    .eq("tenant_id", tenantId);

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

  const { data: currSetting } = await supabase
    .from("business_settings")
    .select("value")
    .eq("key", "currency_symbol")
    .eq("tenant_id", tenantId)
    .eq("is_public", true)
    .maybeSingle();
  const currency = currSetting?.value || "€";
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

  const { data: currSetting } = await supabase
    .from("business_settings")
    .select("value")
    .eq("key", "currency_symbol")
    .eq("tenant_id", tenantId)
    .eq("is_public", true)
    .maybeSingle();

  const currency = currSetting?.value || "€";
  const primaryColor = tenant?.primary_color || "#3B82F6";
  const tenantName = tenant?.name || "";
  const tenantSlug = tenant?.slug || "";
  const logoUrl = tenant?.logo_url || "";
  const apiBase = Deno.env.get("SUPABASE_URL") + "/functions/v1/booking-api";
  const lang = sanitize(body.lang || "en", 5);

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
.btn-primary{background:var(--primary);color:#fff}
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
.extra-item.selected .extra-check{background:var(--primary);border-color:var(--primary);color:#fff}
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
      <div class="field"><label>Date of Birth *</label><input type="date" id="c_dob" required /></div>
      <div class="field"><label>Country</label><input type="text" id="c_country" /></div>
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
        <div id="license_preview" style="display:none;margin-top:8px;position:relative;display:inline-block">
          <img id="license_preview_img" style="height:120px;border-radius:8px;border:1px solid var(--border);object-fit:cover" />
          <button type="button" id="license_remove_btn" style="position:absolute;top:-8px;right:-8px;width:24px;height:24px;border-radius:50%;background:#dc2626;color:#fff;border:none;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center">✕</button>
        </div>
      </div>
    </div>
    <div class="field"><label>Address</label><input type="text" id="c_address" /></div>
    <div class="field"><label>Notes</label><textarea id="c_notes" rows="2" placeholder="Any special requests..."></textarea></div>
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
  const dob = document.getElementById('c_dob');
  pd.min = today;
  rd.min = today;
  if (licExp) licExp.min = today;
  if (dob) dob.max = today;
  // Default: tomorrow pickup, +3 days return
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const ret = new Date(); ret.setDate(ret.getDate() + 4);
  pd.value = tomorrow.toISOString().split('T')[0];
  rd.value = ret.toISOString().split('T')[0];
  pd.addEventListener('change', () => { if (rd.value < pd.value) rd.value = pd.value; rd.min = pd.value; });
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
    if (locations.length > 1) document.getElementById('return_location_field').classList.remove('hidden');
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
      date_of_birth: document.getElementById('c_dob').value || undefined,
      country: document.getElementById('c_country').value || undefined,
      address: document.getElementById('c_address').value || undefined,
      driver_license_number: document.getElementById('c_license').value,
      driver_license_expiry: document.getElementById('c_license_expiry').value,
    }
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
    const required = ['c_first_name','c_last_name','c_email','c_phone','c_license','c_license_expiry','c_dob'];
    for (const id of required) {
      if (!document.getElementById(id).value.trim()) {
        showError('Please fill in all required fields (*).'); return;
      }
    }
    const today = new Date().toISOString().split('T')[0];
    if (document.getElementById('c_license_expiry').value <= today) {
      showError('License expiry date must be in the future.'); return;
    }
    if (document.getElementById('c_dob').value >= today) {
      showError('Date of birth must be in the past.'); return;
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
loadLocations();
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

// ─── EMBED SCRIPT (JavaScript snippet for WordPress/any site) ──────────────
function handleGetEmbedScript(body: any) {
  const apiBase = Deno.env.get("SUPABASE_URL") + "/functions/v1/booking-api";
  const widgetType = sanitize(body.widget || "vehicles", 20);

  const script = `(function(){
  var containers = document.querySelectorAll('[data-suavefleet]');
  if(!containers.length) return;

  var API = "${apiBase}";

  function escHtml(s){
    var d=document.createElement('div');d.textContent=s||'';return d.innerHTML;
  }

  containers.forEach(function(el){
    var slug = el.getAttribute('data-tenant');
    var widget = el.getAttribute('data-widget') || 'vehicles';
    var bookingUrl = el.getAttribute('data-booking-url') || '';
    if(!slug){el.innerHTML='<p style="color:red">Missing data-tenant attribute</p>';return;}

    if(widget === 'vehicles') renderVehicles(el, slug, bookingUrl);
    else if(widget === 'booking') renderBookingWidget(el, slug);
    else el.innerHTML='<p style="color:red">Unknown widget: '+widget+'</p>';
  });

  function renderVehicles(el, slug, bookingUrl){
    el.innerHTML='<div style="text-align:center;padding:40px;color:#64748b">Loading vehicles...</div>';
    fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_vehicles',tenant_slug:slug})})
    .then(function(r){return r.json()})
    .then(function(data){
      if(!data.success){el.innerHTML='<p style="color:red">'+escHtml(data.error)+'</p>';return;}
      // Fetch branding
      return fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get_settings',tenant_slug:slug})})
      .then(function(r){return r.json()})
      .then(function(settings){
        var currencyMap = {'EUR':'€','USD':'$','GBP':'£','XCG':'ƒ','ANG':'ƒ','AWG':'ƒ'};
        var currCode = (settings.settings && settings.settings.currency) || 'EUR';
        var currency = (settings.settings && settings.settings.currency_symbol) || currencyMap[currCode] || currCode+' ';
        var vehicles = data.vehicles || [];
        if(!vehicles.length){el.innerHTML='<div style="text-align:center;padding:40px;color:#64748b">No vehicles available.</div>';return;}

        var css = '<style>.sf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:24px;padding:16px 0;font-family:-apple-system,BlinkMacSystemFont,\\'Segoe UI\\',Roboto,sans-serif}'
          +'.sf-card{background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.1);transition:box-shadow .2s,transform .2s}'
          +'.sf-card:hover{box-shadow:0 10px 25px rgba(0,0,0,.1);transform:translateY(-2px)}'
          +'.sf-img{width:100%;height:200px;object-fit:cover;background:#f1f5f9}'
          +'.sf-info{padding:16px}'
          +'.sf-name{font-size:1.2rem;font-weight:700;margin-bottom:8px;color:#1e293b}'
          +'.sf-year{font-weight:400;color:#64748b;font-size:.9rem}'
          +'.sf-specs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}'
          +'.sf-spec{font-size:.85rem;color:#475569;background:#f1f5f9;padding:3px 8px;border-radius:6px}'
          +'.sf-features{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}'
          +'.sf-feat{font-size:.78rem;color:#334155;background:#e0f2fe;padding:2px 8px;border-radius:20px}'
          +'.sf-price-row{display:flex;align-items:baseline;gap:4px;margin-bottom:4px}'
          +'.sf-price{font-size:1.4rem;font-weight:800;color:#3B82F6}'
          +'.sf-per{font-size:.9rem;color:#64748b}'
          +'.sf-deposit{font-size:.8rem;color:#94a3b8;margin-bottom:12px}'
          +'.sf-btn{display:block;text-align:center;background:#3B82F6;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600;font-size:.95rem;transition:opacity .2s}'
          +'.sf-btn:hover{opacity:.9}'
          +'@media(max-width:640px){.sf-grid{grid-template-columns:1fr;gap:16px}}'
          +'</style>';

        var cards = vehicles.map(function(v){
          var img = v.image_url || 'https://placehold.co/400x250/e2e8f0/64748b?text=No+Image';
          var feats = (v.features||[]).slice(0,4).map(function(f){return '<span class="sf-feat">'+escHtml(f)+'</span>';}).join('');
          var btn = bookingUrl
            ? '<a href="'+escHtml(bookingUrl)+'?car_model_id='+v.id+'" class="sf-btn">Book Now</a>'
            : '<a href="#" class="sf-btn sf-book-inline" data-carid="'+v.id+'">Book Now</a>';
          return '<div class="sf-card">'
            +'<img src="'+escHtml(img)+'" alt="'+escHtml(v.brand+' '+v.model)+'" class="sf-img" loading="lazy"/>'
            +'<div class="sf-info">'
            +'<h3 class="sf-name">'+escHtml(v.brand)+' '+escHtml(v.model)+(v.year?' <span class="sf-year">('+v.year+')</span>':'')+'</h3>'
            +'<div class="sf-specs">'
            +(v.seats?'<span class="sf-spec">👤 '+v.seats+' seats</span>':'')
            +(v.transmission?'<span class="sf-spec">⚙️ '+escHtml(v.transmission)+'</span>':'')
            +(v.fuel_type?'<span class="sf-spec">⛽ '+escHtml(v.fuel_type)+'</span>':'')
            +(v.category?'<span class="sf-spec">🏷️ '+escHtml(v.category)+'</span>':'')
            +'</div>'
            +(feats?'<div class="sf-features">'+feats+'</div>':'')
            +'<div class="sf-price-row"><span class="sf-price">'+escHtml(currency)+Number(v.daily_rate).toFixed(2)+'</span><span class="sf-per">/ day</span></div>'
            +(v.deposit_amount?'<div class="sf-deposit">Deposit: '+escHtml(currency)+Number(v.deposit_amount).toFixed(2)+'</div>':'')
            +btn
            +'</div></div>';
        }).join('');

        el.innerHTML = css + '<div class="sf-grid">' + cards + '</div>';
        // Attach inline booking handlers
        el.querySelectorAll('.sf-book-inline').forEach(function(a){
          a.addEventListener('click', function(e){
            e.preventDefault();
            // Switch this container to the full booking widget
            el.setAttribute('data-widget','booking');
            renderBookingWidget(el, slug);
          });
        });
      });
    })
    .catch(function(err){el.innerHTML='<p style="color:red">Failed to load vehicles</p>';});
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
      var currencyMap = {'EUR':'€','USD':'$','GBP':'£','XCG':'ƒ','ANG':'ƒ','AWG':'ƒ'};
      var currCode = (settings.settings && settings.settings.currency) || 'EUR';
      var currency = (settings.settings && settings.settings.currency_symbol) || currencyMap[currCode] || currCode+' ';
      var taxRate = parseFloat((settings.settings && settings.settings.tax_rate) || '0');
      var vehicles = vehiclesData.vehicles || [];
      var extras = (extrasData.extras || []).filter(function(e){return e.is_active !== false});
      var locations = (locationsData.locations || []).filter(function(l){return l.is_active !== false});
      var today = new Date().toISOString().split('T')[0];

      var state = {step:1,pickup:'',returnD:'',pickupTime:'09:00',returnTime:'18:00',selectedCar:null,selectedExtras:[],pickupLoc:'',returnLoc:'',pickupLocDetails:'',termsAccepted:false,licenseImageData:null,licenseFileName:null,customer:{first_name:'',last_name:'',email:'',phone:'',date_of_birth:'',driver_license_number:'',driver_license_expiry:'',address:'',city:'',country:''},_error:''};

      function render(){
        var pc = '#3B82F6'; // Will be overridden by tenant color
        try { pc = (settings.tenant && settings.tenant.primary_color) || (settings.settings && settings.settings.primary_color) || pc; } catch(e){}

        var html = '<style>'
          +'.bw{font-family:-apple-system,BlinkMacSystemFont,\\'Segoe UI\\',Roboto,sans-serif;max-width:860px;margin:0 auto;color:#1e293b;line-height:1.5}'
          +'.bw *{box-sizing:border-box}'
          // Step indicator with labels
          +'.bw-steps{display:flex;gap:0;margin-bottom:28px;position:relative}'
          +'.bw-step{flex:1;text-align:center;position:relative}'
          +'.bw-step-num{width:32px;height:32px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:.85rem;font-weight:700;border:2px solid #e2e8f0;background:#fff;color:#94a3b8;transition:all .3s;position:relative;z-index:1}'
          +'.bw-step.active .bw-step-num{background:'+pc+';border-color:'+pc+';color:#fff}'
          +'.bw-step.done .bw-step-num{background:'+pc+';border-color:'+pc+';color:#fff;opacity:.7}'
          +'.bw-step-label{display:block;font-size:.75rem;color:#94a3b8;margin-top:4px;font-weight:500}'
          +'.bw-step.active .bw-step-label,.bw-step.done .bw-step-label{color:'+pc+'}'
          +'.bw-step-line{position:absolute;top:16px;left:50%;right:-50%;height:2px;background:#e2e8f0;z-index:0}'
          +'.bw-step.done .bw-step-line{background:'+pc+'}'
          +'.bw-step:last-child .bw-step-line{display:none}'
          // Card wrapper
          +'.bw-card{background:#fff;border:1px solid #e8ecf1;border-radius:16px;padding:24px;margin-bottom:16px;box-shadow:0 1px 3px rgba(0,0,0,.04)}'
          +'.bw h2{font-size:1.25rem;font-weight:700;margin:0 0 20px 0}'
          +'.bw h3{font-size:1rem;font-weight:600;margin:0 0 12px 0;color:#334155}'
          // Form elements
          +'.bw-row{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}@media(max-width:500px){.bw-row{grid-template-columns:1fr}}'
          +'.bw-field{margin-bottom:14px}'
          +'.bw label{display:block;font-size:.82rem;font-weight:600;margin-bottom:5px;color:#475569}'
          +'.bw input,.bw select,.bw textarea{width:100%;padding:11px 14px;border:1.5px solid #e2e8f0;border-radius:10px;font-size:.95rem;outline:none;transition:border-color .2s,box-shadow .2s;background:#fff;color:#1e293b}'
          +'.bw input:focus,.bw select:focus,.bw textarea:focus{border-color:'+pc+';box-shadow:0 0 0 3px '+pc+'1a}'
          +'.bw textarea{resize:none}'
          // Buttons
          +'.bw-actions{display:flex;gap:12px;margin-top:20px}'
          +'.bw-btn{flex:1;background:'+pc+';color:#fff;border:none;padding:13px 20px;border-radius:10px;font-weight:600;font-size:.95rem;cursor:pointer;transition:all .2s}.bw-btn:hover{opacity:.9;transform:translateY(-1px)}.bw-btn:disabled{opacity:.45;cursor:not-allowed;transform:none}'
          +'.bw-btn-outline{flex:1;background:#fff;color:#475569;border:1.5px solid #e2e8f0;padding:13px 20px;border-radius:10px;font-weight:600;font-size:.95rem;cursor:pointer;transition:all .2s}.bw-btn-outline:hover{border-color:#cbd5e1;background:#f8fafc}'
          // Vehicle cards
          +'.bw-car-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;margin-bottom:16px}'
          +'.bw-car{background:#fff;border:2px solid #e8ecf1;border-radius:14px;overflow:hidden;cursor:pointer;transition:all .2s}'
          +'.bw-car:hover{border-color:#cbd5e1;box-shadow:0 4px 12px rgba(0,0,0,.06)}'
          +'.bw-car.selected{border-color:'+pc+';box-shadow:0 0 0 3px '+pc+'1a}'
          +'.bw-car-img{width:100%;height:180px;object-fit:cover;background:#f1f5f9}'
          +'.bw-car-info{padding:14px}'
          +'.bw-car-name{font-weight:700;font-size:1.05rem;margin-bottom:6px;color:#1e293b}'
          +'.bw-car-specs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}'
          +'.bw-car-spec{font-size:.78rem;color:#64748b;background:#f1f5f9;padding:3px 8px;border-radius:6px}'
          +'.bw-car-price{font-weight:800;color:'+pc+';font-size:1.2rem}'
          +'.bw-car-price span{font-size:.85rem;font-weight:400;color:#94a3b8}'
          // Extras
          +'.bw-extra{display:flex;align-items:center;gap:14px;padding:14px;border:1.5px solid #e8ecf1;border-radius:12px;margin-bottom:10px;cursor:pointer;transition:all .2s}'
          +'.bw-extra:hover{border-color:#cbd5e1}'
          +'.bw-extra.selected{border-color:'+pc+';background:'+pc+'08}'
          +'.bw-extra-check{width:22px;height:22px;border:2px solid #cbd5e1;border-radius:6px;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:all .2s;font-size:.8rem}'
          +'.bw-extra.selected .bw-extra-check{background:'+pc+';border-color:'+pc+';color:#fff}'
          +'.bw-extra-info{flex:1}'
          +'.bw-extra-name{font-weight:600;font-size:.95rem}'
          +'.bw-extra-desc{font-size:.8rem;color:#64748b;margin-top:2px}'
          +'.bw-extra-price{font-weight:700;color:'+pc+';white-space:nowrap;font-size:.95rem}'
          // License upload
          +'.bw-upload-area{display:flex;align-items:center;gap:10px;padding:16px;border:2px dashed #e2e8f0;border-radius:12px;cursor:pointer;color:#64748b;font-size:.9rem;transition:border-color .2s}'
          +'.bw-upload-area:hover{border-color:'+pc+'}'
          +'.bw-upload-preview{position:relative;display:inline-block;margin-top:8px}'
          +'.bw-upload-preview img{height:100px;border-radius:10px;border:1px solid #e2e8f0;object-fit:cover}'
          +'.bw-upload-remove{position:absolute;top:-8px;right:-8px;width:24px;height:24px;border-radius:50%;background:#ef4444;color:#fff;border:none;cursor:pointer;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 4px rgba(0,0,0,.15)}'
          // Terms
          +'.bw-terms{padding:14px;border:1.5px solid #e8ecf1;border-radius:12px;background:#f8fafc;margin-top:16px}'
          +'.bw-terms label{display:flex;align-items:flex-start;gap:10px;cursor:pointer;font-weight:400;font-size:.88rem;line-height:1.5;color:#475569}'
          +'.bw-terms input[type=checkbox]{margin-top:3px;width:18px;height:18px;accent-color:'+pc+';flex-shrink:0;cursor:pointer}'
          // Summary
          +'.bw-summary{background:#f8fafc;border-radius:14px;padding:18px;border:1px solid #e8ecf1}'
          +'.bw-summary-row{display:flex;justify-content:space-between;padding:5px 0;font-size:.9rem;color:#475569}'
          +'.bw-summary-total{display:flex;justify-content:space-between;padding:10px 0;font-weight:700;font-size:1.15rem;border-top:2px solid #e2e8f0;margin-top:8px;color:#1e293b}'
          // Success
          +'.bw-success{text-align:center;padding:40px 16px}'
          +'.bw-success-icon{width:64px;height:64px;border-radius:50%;background:#dcfce7;display:inline-flex;align-items:center;justify-content:center;font-size:1.8rem;margin-bottom:16px}'
          +'.bw-success h2{color:#16a34a;margin-bottom:8px}'
          +'.bw-ref{font-size:1.4rem;font-weight:800;color:'+pc+';margin:12px 0}'
          // Error
          +'.bw-error{color:#dc2626;background:#fef2f2;padding:10px 14px;border-radius:10px;font-size:.88rem;margin-bottom:14px;border:1px solid #fecaca}'
          +'</style>';

        html += '<div class="bw">';
        // Steps indicator with labels
        var stepLabels = ['Dates','Vehicle','Details','Review'];
        html += '<div class="bw-steps">';
        for(var i=0;i<4;i++){
          html+='<div class="bw-step'+(i+1===state.step?' active':'')+(i+1<state.step?' done':'')+'">'
            +'<div class="bw-step-line"></div>'
            +'<div class="bw-step-num">'+(i+1<state.step?'✓':(i+1))+'</div>'
            +'<span class="bw-step-label">'+stepLabels[i]+'</span></div>';
        }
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
            // Show pickup location details field if selected location requires it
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
          html+='<div class="bw-row"><div><label>Date of Birth *</label><input type="date" id="bw-dob" value="'+escHtml(state.customer.date_of_birth)+'" max="'+today+'"></div><div><label>Country</label><input id="bw-country" value="'+escHtml(state.customer.country||"")+'" placeholder="e.g. Netherlands"></div></div>';

          // Driver License section
          html+='<div style="border:1.5px solid #e8ecf1;border-radius:14px;padding:16px;margin:16px 0">';
          html+='<h3>🪪 Driver License</h3>';
          html+='<div class="bw-row"><div><label>License Number *</label><input id="bw-license" value="'+escHtml(state.customer.driver_license_number)+'" placeholder="e.g. 1234567890"></div><div><label>Expiry Date *</label><input type="date" id="bw-license-exp" value="'+escHtml(state.customer.driver_license_expiry)+'" min="'+today+'"></div></div>';
          // License image upload
          html+='<div><label>License Photo</label>';
          if(state.licenseImageData){
            html+='<div class="bw-upload-preview"><img src="'+state.licenseImageData+'" /><button class="bw-upload-remove" id="bw-lic-remove">✕</button></div>';
          } else {
            html+='<label class="bw-upload-area" id="bw-lic-upload-label">📷 Upload a photo of your driver license<input type="file" accept="image/*" id="bw-lic-input" style="display:none"></label>';
          }
          html+='</div></div>';

          html+='<div class="bw-row"><div><label>Address</label><input id="bw-addr" value="'+escHtml(state.customer.address)+'" placeholder="Street address"></div><div><label>City</label><input id="bw-city" value="'+escHtml(state.customer.city)+'" placeholder="Amsterdam"></div></div>';
          html+='<div class="bw-field"><label>Notes</label><textarea id="bw-notes" rows="2" placeholder="Any special requests..."></textarea></div>';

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
          var tax = (subtotal+extrasTotal)*taxRate/100;
          var total = subtotal+extrasTotal+tax;
          html+='<div class="bw-summary" style="margin-top:20px">';
          html+='<div class="bw-summary-row"><span>'+escHtml((state.selectedCar?state.selectedCar.brand+' '+state.selectedCar.model:''))+' × '+days+' day'+(days>1?'s':'')+'</span><span>'+currency+subtotal.toFixed(2)+'</span></div>';
          if(extrasTotal>0) html+='<div class="bw-summary-row"><span>Extras</span><span>'+currency+extrasTotal.toFixed(2)+'</span></div>';
          if(tax>0) html+='<div class="bw-summary-row"><span>Tax ('+taxRate+'%)</span><span>'+currency+tax.toFixed(2)+'</span></div>';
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
          // Auto-update return min when pickup changes
          if(pickupInput) pickupInput.addEventListener('change',function(){ if(returnInput){ returnInput.min=pickupInput.value; if(returnInput.value<pickupInput.value) returnInput.value=pickupInput.value; }});
          // Re-render when pickup location changes (to show/hide details field)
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
            // Validate pickup location details if required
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
          // Save form state helper
          function saveForm(){
            var fn=el.querySelector('#bw-fn');if(fn)state.customer.first_name=fn.value;
            var ln=el.querySelector('#bw-ln');if(ln)state.customer.last_name=ln.value;
            var em=el.querySelector('#bw-email');if(em)state.customer.email=em.value;
            var ph=el.querySelector('#bw-phone');if(ph)state.customer.phone=ph.value;
            var dob=el.querySelector('#bw-dob');if(dob)state.customer.date_of_birth=dob.value;
            var lic=el.querySelector('#bw-license');if(lic)state.customer.driver_license_number=lic.value;
            var licExp=el.querySelector('#bw-license-exp');if(licExp)state.customer.driver_license_expiry=licExp.value;
            var co=el.querySelector('#bw-country');if(co)state.customer.country=co.value;
            var ad=el.querySelector('#bw-addr');if(ad)state.customer.address=ad.value;
            var ci=el.querySelector('#bw-city');if(ci)state.customer.city=ci.value;
            var terms=el.querySelector('#bw-terms');if(terms)state.termsAccepted=terms.checked;
          }
          // Extras toggle
          el.querySelectorAll('.bw-extra').forEach(function(e){
            e.addEventListener('click',function(){
              var idx=parseInt(e.getAttribute('data-extidx'));
              var eid=extras[idx].id;
              var i=state.selectedExtras.indexOf(eid);
              if(i===-1) state.selectedExtras.push(eid); else state.selectedExtras.splice(i,1);
              saveForm();render();
            });
          });
          // License image upload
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
          // Book button
          var bookBtn=el.querySelector('#bw-book');
          if(bookBtn)bookBtn.addEventListener('click',function(){
            saveForm();
            if(!state.customer.first_name||!state.customer.last_name||!state.customer.email||!state.customer.phone||!state.customer.date_of_birth||!state.customer.driver_license_number||!state.customer.driver_license_expiry){state._error='Please fill in all required fields (*).';render();return;}
            if(state.customer.driver_license_expiry<=today){state._error='License expiry must be in the future.';render();return;}
            if(state.customer.date_of_birth>=today){state._error='Date of birth must be in the past.';render();return;}
            if(!state.termsAccepted){state._error='Please accept the Terms and Conditions.';render();return;}
            state._error='';
            bookBtn.disabled=true;bookBtn.textContent='Creating booking...';
            var payload = {
              action:'create_booking',tenant_slug:slug,car_model_id:state.selectedCar.id,
              pickup_date:state.pickup+'T'+state.pickupTime+':00',
              return_date:state.returnD+'T'+state.returnTime+':00',
              customer:state.customer,
              extras:state.selectedExtras.length?state.selectedExtras:undefined
            };
            if(state.pickupLoc) payload.pickup_location_id=state.pickupLoc;
            if(state.returnLoc) payload.return_location_id=state.returnLoc;
            if(state.pickupLocDetails) payload.pickup_location_details=state.pickupLocDetails;
            fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
            .then(function(r){return r.json()}).then(function(d){
              if(!d.success){state._error=d.error||'Booking failed. Please try again.';render();return;}
              // Upload license image if present (best-effort, using client_id from response)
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

})();`;

  return new Response(script, {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      ...corsHeaders,
    },
  });
}
