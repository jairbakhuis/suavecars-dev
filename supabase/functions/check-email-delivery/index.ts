import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    console.log("Starting email delivery check...");

    // Find reservations created in the last 24h that are missing a confirmation email log
    // and haven't already been retried 3+ times
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // Get reservations created in last 24h with status confirmed or pending
    const { data: recentReservations, error: resError } = await supabase
      .from("reservations")
      .select("id, reservation_number, tenant_id, client_id, status")
      .gte("created_at", twentyFourHoursAgo)
      .in("status", ["confirmed", "pending"]);

    if (resError) {
      throw new Error(`Failed to query reservations: ${resError.message}`);
    }

    if (!recentReservations || recentReservations.length === 0) {
      console.log("No recent reservations found. Nothing to check.");
      return new Response(
        JSON.stringify({ success: true, message: "No recent reservations to check", checked: 0, retried: 0 }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const reservationIds = recentReservations.map((r: any) => r.id);

    // Get existing email logs for these reservations
    const { data: existingLogs, error: logsError } = await supabase
      .from("email_send_logs")
      .select("reservation_id, status, retry_count")
      .in("reservation_id", reservationIds)
      .eq("email_type", "confirmation");

    if (logsError) {
      throw new Error(`Failed to query email logs: ${logsError.message}`);
    }

    // Build a map of reservation_id -> best log status
    const logMap = new Map<string, { hasSent: boolean; maxRetries: number }>();
    for (const log of existingLogs || []) {
      const existing = logMap.get(log.reservation_id) || { hasSent: false, maxRetries: 0 };
      if (log.status === "sent") existing.hasSent = true;
      existing.maxRetries = Math.max(existing.maxRetries, log.retry_count || 0);
      logMap.set(log.reservation_id, existing);
    }

    // Find reservations that have a failed send attempt and are under retry cap.
    // If there's no log at all, skip — it means the email was never triggered
    // (e.g. admin-created reservations where email is intentionally manual).
    const missingEmail = recentReservations.filter((r: any) => {
      const logInfo = logMap.get(r.id);
      if (!logInfo) return false; // No log = email was never intended, skip
      if (logInfo.hasSent) return false; // Already sent successfully
      if (logInfo.maxRetries >= 3) return false; // Max retries reached
      return true; // Has a failed attempt, retry it
    });

    console.log(`Found ${missingEmail.length} reservations missing confirmation email out of ${recentReservations.length} checked.`);

    let retriedCount = 0;
    let failedCount = 0;

    for (const reservation of missingEmail) {
      const currentRetries = logMap.get(reservation.id)?.maxRetries || 0;
      
      try {
        console.log(`Retrying email for reservation ${reservation.reservation_number} (attempt ${currentRetries + 1})...`);

        // Call the send-reservation-email function
        const response = await fetch(`${supabaseUrl}/functions/v1/send-reservation-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${anonKey}`,
          },
          body: JSON.stringify({ reservationId: reservation.id }),
        });

        if (!response.ok) {
          const errorBody = await response.text();
          throw new Error(`HTTP ${response.status}: ${errorBody}`);
        }

        // The send-reservation-email function now logs its own success.
        // But if it was called by the checker, update retry_count on existing failed log
        // or the send function will create a new log entry.
        console.log(`Successfully retried email for ${reservation.reservation_number}`);
        retriedCount++;
      } catch (err: any) {
        console.error(`Failed to retry email for ${reservation.reservation_number}:`, err.message);
        failedCount++;

        // Log the failure
        await supabase.from("email_send_logs").insert({
          reservation_id: reservation.id,
          tenant_id: reservation.tenant_id,
          email_type: "confirmation",
          status: "failed",
          error_message: err.message?.substring(0, 500),
          retry_count: currentRetries + 1,
        });
      }
    }

    const summary = `Check complete. Checked: ${recentReservations.length}, Missing: ${missingEmail.length}, Retried: ${retriedCount}, Failed: ${failedCount}`;
    console.log(summary);

    return new Response(
      JSON.stringify({
        success: true,
        message: summary,
        checked: recentReservations.length,
        missing: missingEmail.length,
        retried: retriedCount,
        failed: failedCount,
      }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error: any) {
    console.error("Error in check-email-delivery:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
});
