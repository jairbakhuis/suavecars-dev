import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Check if this is a manual send (has body) or cron (no body)
    let body: any = null;
    try {
      const text = await req.text();
      if (text) body = JSON.parse(text);
    } catch {}

    if (body?.reminderId && body?.reservationId) {
      // ========== MANUAL MODE ==========
      const { reminderId, reservationId } = body;
      await sendSingleReminder(supabase, reminderId, reservationId, resendApiKey);
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } else {
      // ========== CRON MODE ==========
      const count = await processCronReminders(supabase, resendApiKey);
      return new Response(JSON.stringify({ success: true, sent: count }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (error) {
    console.error("Error in send-reminder-emails:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function sendSingleReminder(
  supabase: any,
  reminderId: string,
  reservationId: string,
  resendApiKey: string | undefined
) {
  // Fetch reminder
  const { data: reminder, error: rErr } = await supabase
    .from("communication_reminders")
    .select("*")
    .eq("id", reminderId)
    .single();
  if (rErr || !reminder) throw new Error("Reminder not found");

  // Fetch reservation with client, vehicle, locations
  const { data: reservation, error: resErr } = await supabase
    .from("reservations")
    .select(`
      *,
      clients(*),
      vehicles(*, car_models(*)),
      pickup_location:pickup_locations!reservations_pickup_location_id_fkey(*),
      return_location:pickup_locations!reservations_return_location_id_fkey(*)
    `)
    .eq("id", reservationId)
    .single();
  if (resErr || !reservation) throw new Error("Reservation not found");

  const client = reservation.clients;
  if (!client?.email) throw new Error("Client has no email address");

  // Get tenant sender settings
  const tenantId = reminder.tenant_id;
  const { data: senderSettings } = await supabase
    .from("business_settings")
    .select("key, value")
    .eq("tenant_id", tenantId)
    .in("key", ["email_sender_name", "business_email", "business_name"]);

  const settingsMap: Record<string, string> = {};
  (senderSettings || []).forEach((s: any) => { settingsMap[s.key] = s.value; });

  const senderName = settingsMap.email_sender_name || settingsMap.business_name || "Car Rental";
  const replyTo = settingsMap.business_email || undefined;

  // Replace placeholders
  const vehicle = reservation.vehicles;
  const carModel = vehicle?.car_models;
  const vehicleName = carModel ? `${carModel.brand} ${carModel.model}` : "Vehicle";

  const pickupLoc = reservation.pickup_location?.name || reservation.pickup_location_details || "";
  const returnLoc = reservation.return_location?.name || reservation.return_location_details || "";
  const location = reminder.reminder_type === "before_pickup" ? pickupLoc : returnLoc;

  const startDate = new Date(reservation.start_date);
  const endDate = new Date(reservation.end_date);

  const replacements: Record<string, string> = {
    "{{client_name}}": `${client.first_name} ${client.last_name}`,
    "{{vehicle}}": vehicleName,
    "{{start_date}}": startDate.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
    "{{end_date}}": endDate.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
    "{{start_time}}": startDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
    "{{end_time}}": endDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
    "{{location}}": location,
  };

  let subject = reminder.email_subject;
  let htmlBody = reminder.email_body;
  for (const [placeholder, value] of Object.entries(replacements)) {
    subject = subject.replaceAll(placeholder, value);
    htmlBody = htmlBody.replaceAll(placeholder, value);
  }

  // Convert newlines to <br> for HTML
  htmlBody = htmlBody.replace(/\n/g, "<br>");

  // Send email via Resend
  if (!resendApiKey) throw new Error("RESEND_API_KEY not configured");

  const emailRes = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `${senderName} <noreply@suavecars.com>`,
      to: [client.email],
      subject,
      html: htmlBody,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });

  if (!emailRes.ok) {
    const errText = await emailRes.text();
    throw new Error(`Resend error: ${errText}`);
  }

  // Log the send
  await supabase.from("reminder_logs").upsert(
    { reminder_id: reminderId, reservation_id: reservationId },
    { onConflict: "reminder_id,reservation_id" }
  );

  console.log(`Reminder sent: ${reminder.name} -> ${client.email} for reservation ${reservationId}`);
}

async function processCronReminders(supabase: any, resendApiKey: string | undefined) {
  // Get all active reminders
  const { data: reminders, error } = await supabase
    .from("communication_reminders")
    .select("*")
    .eq("is_active", true);

  if (error || !reminders?.length) return 0;

  let sentCount = 0;
  const now = new Date();

  for (const reminder of reminders) {
    // Calculate the target window
    const offsetMs = reminder.time_unit === "days"
      ? reminder.time_value * 24 * 60 * 60 * 1000
      : reminder.time_value * 60 * 60 * 1000;

    // The target time is: reservation date - offset
    // We want reservations where (date - offset) falls within the last 15 minutes
    const windowStart = new Date(now.getTime() + offsetMs - 15 * 60 * 1000);
    const windowEnd = new Date(now.getTime() + offsetMs);

    const dateField = reminder.reminder_type === "before_pickup" ? "start_date" : "end_date";
    const statusFilter = reminder.reminder_type === "before_pickup"
      ? ["confirmed", "pending"]
      : ["active"];

    // Find matching reservations for this tenant
    const { data: reservations } = await supabase
      .from("reservations")
      .select("id")
      .eq("tenant_id", reminder.tenant_id)
      .in("status", statusFilter)
      .gte(dateField, windowStart.toISOString())
      .lte(dateField, windowEnd.toISOString());

    if (!reservations?.length) continue;

    // Check which ones haven't been sent yet
    const reservationIds = reservations.map((r: any) => r.id);
    const { data: existingLogs } = await supabase
      .from("reminder_logs")
      .select("reservation_id")
      .eq("reminder_id", reminder.id)
      .in("reservation_id", reservationIds);

    const sentIds = new Set((existingLogs || []).map((l: any) => l.reservation_id));
    const unsentIds = reservationIds.filter((id: string) => !sentIds.has(id));

    for (const reservationId of unsentIds) {
      try {
        await sendSingleReminder(supabase, reminder.id, reservationId, resendApiKey);
        sentCount++;
      } catch (err) {
        console.error(`Failed to send reminder ${reminder.id} for reservation ${reservationId}:`, err);
      }
    }
  }

  console.log(`Cron: sent ${sentCount} reminders`);
  return sentCount;
}
