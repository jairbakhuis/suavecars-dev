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
      default:
        return errorResponse(`Unknown action: '${action}'. Valid actions: get_vehicles, get_vehicle, check_availability, get_extras, get_locations, get_settings, create_booking, get_booking, modify_booking, cancel_booking, get_vehicles_widget, get_booking_widget`);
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

  return jsonResponse({ success: true, settings, seasons: seasons || [] });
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
  const { data: existingClient } = await supabase
    .from("clients")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("phone", sanitize(customer.phone, 30))
    .maybeSingle();

  if (existingClient) {
    clientId = existingClient.id;
    // Update client info
    await supabase.from("clients").update({
      first_name: sanitize(customer.first_name, 100),
      last_name: sanitize(customer.last_name, 100),
      email: sanitize(customer.email, 255),
      address: sanitize(customer.address, 500),
      city: sanitize(customer.city, 100),
      country: sanitize(customer.country, 100),
    }).eq("id", clientId);
  } else {
    const { data: newClient, error: clientErr } = await supabase
      .from("clients")
      .insert({
        tenant_id: tenantId,
        first_name: sanitize(customer.first_name, 100),
        last_name: sanitize(customer.last_name, 100),
        phone: sanitize(customer.phone, 30),
        email: sanitize(customer.email, 255),
        address: sanitize(customer.address, 500),
        city: sanitize(customer.city, 100),
        country: sanitize(customer.country, 100),
        communication_preference: customer.communication_preference || "email",
      })
      .select("id")
      .single();

    if (clientErr || !newClient) return errorResponse("Failed to create client record", 500);
    clientId = newClient.id;
  }

  // Generate numbers
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 5).toUpperCase();
  const reservationNumber = `RES-${ts}${rand}`;
  const contractNumber = `CON-${ts}${rand}`;
  const invoiceNumber = `INV-${ts}${rand}`;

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
    headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders },
  });
}
