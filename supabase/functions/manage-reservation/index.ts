import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface ManageRequest {
  reservation_number: string;
  email: string;
  action: "lookup" | "modify_dates" | "cancel";
  new_start_date?: string;
  new_end_date?: string;
}

// Simple in-memory rate limiter (per instance)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 10; // max requests per window
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count++;
  if (entry.count > RATE_LIMIT_MAX) return true;
  return false;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body: ManageRequest = await req.json();
    const { reservation_number, email, action, new_start_date, new_end_date } = body;

    if (!reservation_number || !email) {
      return new Response(
        JSON.stringify({ error: "Reservation number and email are required" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Validate input lengths to prevent abuse
    if (reservation_number.length > 30 || email.length > 255) {
      return new Response(
        JSON.stringify({ error: "Invalid input" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Rate limit by email (normalized)
    const rateLimitKey = email.toLowerCase().trim();
    if (isRateLimited(rateLimitKey)) {
      return new Response(
        JSON.stringify({ error: "Too many requests. Please try again later." }),
        { status: 429, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Lookup reservation by number and verify email match
    const { data: reservation, error: resError } = await supabase
      .from("reservations")
      .select(`
        *,
        clients(*),
        vehicles(*, car_models(*)),
        pickup_locations:pickup_location_id(name, address),
        return_locations:return_location_id(name, address),
        reservation_extras(*, rental_extras(name))
      `)
      .eq("reservation_number", reservation_number)
      .maybeSingle();

    if (resError) {
      console.error("Lookup error:", resError.message);
      return new Response(
        JSON.stringify({ error: "Failed to look up reservation" }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Use a generic "not found" message for both not-found and email mismatch
    // to prevent reservation number enumeration
    if (!reservation) {
      return new Response(
        JSON.stringify({ error: "Reservation not found or email does not match" }),
        { status: 404, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Verify email matches client
    const client = reservation.clients;
    if (!client?.email || client.email.toLowerCase() !== email.toLowerCase()) {
      // Same generic error to prevent enumeration
      return new Response(
        JSON.stringify({ error: "Reservation not found or email does not match" }),
        { status: 404, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Check if reservation is in a modifiable status
    if (["cancelled", "completed", "active"].includes(reservation.status)) {
      return new Response(
        JSON.stringify({ error: `Reservation is ${reservation.status} and cannot be modified`, reservation }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Get cutoff hours setting (filter by tenant)
    const tenantId = reservation.tenant_id;
    const { data: cutoffSetting } = await supabase
      .from("business_settings")
      .select("value")
      .eq("key", "modification_cutoff_hours")
      .eq("tenant_id", tenantId)
      .maybeSingle();

    const cutoffHours = parseInt(cutoffSetting?.value || "24", 10);
    const pickupTime = new Date(reservation.start_date).getTime();
    const now = Date.now();
    const hoursUntilPickup = (pickupTime - now) / (1000 * 60 * 60);
    const canModify = hoursUntilPickup > cutoffHours;

    // For lookup, return reservation data with modification status
    if (action === "lookup") {
      return new Response(
        JSON.stringify({ reservation, canModify, cutoffHours, hoursUntilPickup: Math.floor(hoursUntilPickup) }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // For modifications, check cutoff
    if (!canModify) {
      return new Response(
        JSON.stringify({
          error: `Modifications are no longer allowed. The cutoff is ${cutoffHours} hours before pickup.`,
          canModify: false,
          cutoffHours,
        }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Handle cancellation
    if (action === "cancel") {
      const { error: cancelError } = await supabase
        .from("reservations")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", reservation.id);

      if (cancelError) {
        return new Response(
          JSON.stringify({ error: "Failed to cancel reservation" }),
          { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      // Send cancellation notification email
      await sendNotificationEmail(supabase, reservation, client, "cancelled");

      return new Response(
        JSON.stringify({ success: true, message: "Reservation cancelled successfully" }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Handle date modification
    if (action === "modify_dates") {
      if (!new_start_date || !new_end_date) {
        return new Response(
          JSON.stringify({ error: "New start and end dates are required" }),
          { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      const newStart = new Date(new_start_date);
      const newEnd = new Date(new_end_date);

      if (isNaN(newStart.getTime()) || isNaN(newEnd.getTime())) {
        return new Response(
          JSON.stringify({ error: "Invalid date format" }),
          { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      if (newEnd <= newStart) {
        return new Response(
          JSON.stringify({ error: "End date must be after start date" }),
          { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      // Check vehicle availability for new dates (excluding current reservation)
      const { data: conflicting } = await supabase
        .from("reservations")
        .select("id")
        .eq("vehicle_id", reservation.vehicle_id)
        .neq("id", reservation.id)
        .not("status", "in", '("cancelled","completed")')
        .lte("start_date", new_end_date)
        .gte("end_date", new_start_date);

      if (conflicting && conflicting.length > 0) {
        return new Response(
          JSON.stringify({ error: "Vehicle is not available for the selected dates" }),
          { status: 409, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      // Recalculate total
      const newDays = Math.max(1, Math.ceil((newEnd.getTime() - newStart.getTime()) / (1000 * 60 * 60 * 24)));
      const dailyRate = reservation.daily_rate || 0;
      const extrasTotal = (reservation.reservation_extras || []).reduce(
        (sum: number, e: any) => sum + (e.total_price || 0), 0
      );

      // Get location fees
      const pickupFee = reservation.pickup_locations?.pickup_fee || 0;
      const dropoffFee = reservation.return_locations?.dropoff_fee || 0;

      const newSubtotal = (newDays * dailyRate) + extrasTotal + pickupFee + dropoffFee;

      // Get tax rate (filter by tenant)
      const { data: taxSetting } = await supabase
        .from("business_settings")
        .select("value")
        .eq("key", "tax_rate")
        .eq("tenant_id", tenantId)
        .maybeSingle();

      const taxRate = parseFloat(taxSetting?.value || "0");
      const taxAmount = taxRate > 0 ? newSubtotal * (taxRate / 100) : 0;
      const newTotal = newSubtotal + taxAmount;

      // Update reservation
      const { error: updateError } = await supabase
        .from("reservations")
        .update({
          start_date: new_start_date,
          end_date: new_end_date,
          total_amount: newTotal,
          updated_at: new Date().toISOString(),
        })
        .eq("id", reservation.id);

      if (updateError) {
        return new Response(
          JSON.stringify({ error: "Failed to update reservation" }),
          { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      // Update invoice if exists
      const { data: invoice } = await supabase
        .from("invoices")
        .select("id")
        .eq("reservation_id", reservation.id)
        .maybeSingle();

      if (invoice) {
        await supabase
          .from("invoices")
          .update({
            subtotal: newSubtotal,
            tax_amount: taxAmount,
            total_amount: newTotal,
            updated_at: new Date().toISOString(),
          })
          .eq("id", invoice.id);
      }

      // Send updated confirmation email
      await sendNotificationEmail(supabase, {
        ...reservation,
        start_date: new_start_date,
        end_date: new_end_date,
        total_amount: newTotal,
      }, client, "modified");

      return new Response(
        JSON.stringify({
          success: true,
          message: "Reservation updated successfully",
          new_total: newTotal,
          new_days: newDays,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error: any) {
    console.error("Error in manage-reservation:", error);
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred" }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
});

async function sendNotificationEmail(
  supabase: any,
  reservation: any,
  client: any,
  type: "modified" | "cancelled"
) {
  try {
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) {
      console.log("RESEND_API_KEY not configured, skipping notification email");
      return;
    }

    // Get settings
    const tenantId = reservation.tenant_id;
    const { data: settingsData } = await supabase
      .from("business_settings")
      .select("key, value")
      .eq("tenant_id", tenantId)
      .in("key", [
        "business_name", "company_name", "email_sender_name",
        "email_reply_to", "business_email", "company_email", "currency"
      ]);

    const settings = settingsData || [];
    const getSetting = (key: string, fallback: string = "") =>
      settings.find((s: any) => s.key === key)?.value || fallback;

    const companyName = getSetting("business_name", getSetting("company_name", "Car Rental"));
    const senderName = getSetting("email_sender_name", companyName);
    const replyTo = (getSetting("email_reply_to", getSetting("business_email", getSetting("company_email"))) || "").trim() || undefined;
    console.log("[manage-reservation] reply_to resolved to:", replyTo || "(none)");
    const currencyCode = getSetting("currency", "EUR");
    const currencySymbols: Record<string, string> = { EUR: "€", USD: "$", XCG: "ƒ" };
    const cs = currencySymbols[currencyCode] || currencyCode + " ";
    const fmtAmount = (amount: number) => `${cs}${amount.toFixed(2)}`;

    const resendModule = await import("https://esm.sh/resend@2.0.0");
    const resend = new resendModule.Resend(resendApiKey);

    const clientName = `${client?.first_name || ""} ${client?.last_name || ""}`.trim();
    const vehicle = reservation.vehicles;
    const carModel = vehicle?.car_models;
    const vehicleName = `${carModel?.brand || ""} ${carModel?.model || ""}`.trim();

    const isModified = type === "modified";
    const subject = isModified
      ? `Reservation Updated — ${reservation.reservation_number}`
      : `Reservation Cancelled — ${reservation.reservation_number}`;

    const statusHtml = isModified
      ? `<div style="background: #dbeafe; border-left: 4px solid #2563eb; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 0; font-weight: bold; color: #1e40af;">📝 Your reservation has been updated</p>
          <p style="margin: 5px 0 0 0; color: #1e3a8a; font-size: 14px;">Your new dates are confirmed below.</p>
        </div>`
      : `<div style="background: #fef2f2; border-left: 4px solid #dc2626; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 0; font-weight: bold; color: #991b1b;">❌ Your reservation has been cancelled</p>
          <p style="margin: 5px 0 0 0; color: #991b1b; font-size: 14px;">If this was a mistake, please contact us to rebook.</p>
        </div>`;

    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="text-align: center; padding: 20px 0; border-bottom: 2px solid #2563eb;">
    <h1 style="margin: 0; color: #2563eb; font-size: 24px;">${companyName}</h1>
  </div>
  <div style="padding: 20px 0;">
    <p>Dear ${client?.first_name || "Customer"},</p>
    ${statusHtml}
  </div>
  <div style="background: #f8fafc; border-radius: 8px; padding: 20px; margin: 20px 0;">
    <table style="width: 100%;">
      <tr><td style="padding: 6px 0; color: #64748b;">Reservation #:</td><td style="padding: 6px 0; font-weight: bold;">${reservation.reservation_number}</td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;">Vehicle:</td><td style="padding: 6px 0;">${vehicleName}</td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;">Pickup:</td><td style="padding: 6px 0;">${formatDate(reservation.start_date)}</td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;">Return:</td><td style="padding: 6px 0;">${formatDate(reservation.end_date)}</td></tr>
      ${isModified ? `<tr><td style="padding: 6px 0; font-weight: bold;">New Total:</td><td style="padding: 6px 0; font-weight: bold;">${fmtAmount(reservation.total_amount || 0)}</td></tr>` : ""}
    </table>
  </div>
  <div style="padding: 20px 0; border-top: 1px solid #eee;">
    <p style="margin: 0; color: #64748b; font-size: 14px;">Thank you for choosing ${companyName}!</p>
  </div>
</body>
</html>`;

    // Send to client
    const emailOptions: any = {
      from: `${senderName} <noreply@gdcarrental.com>`,
      to: [client.email],
      subject,
      html,
    };
    if (replyTo) emailOptions.reply_to = replyTo;
    await resend.emails.send(emailOptions);
    console.log(`${type} email sent to client:`, client.email);

    // Send admin notification
    if (replyTo && replyTo !== client.email) {
      await resend.emails.send({
        from: `${senderName} <noreply@gdcarrental.com>`,
        to: [replyTo],
        subject: `Reservation ${isModified ? "Modified" : "Cancelled"}: ${clientName} — ${reservation.reservation_number}`,
        html,
      });
      console.log(`${type} admin notification sent to:`, replyTo);
    }
  } catch (err: any) {
    console.error("Failed to send notification email:", err.message);
  }
}
