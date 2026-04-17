import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

/**
 * Zoho Bulk Sync Edge Function
 *
 * Finds all invoices with zoho_sync_status = 'pending' or 'failed' for a tenant
 * and syncs them sequentially (respecting Zoho rate limits).
 *
 * POST body: { tenantId }
 * Returns: { total, synced, failed, errors[] }
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { tenantId } = body;

    if (!tenantId) {
      return new Response(
        JSON.stringify({ error: "tenantId is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const adminClient = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Find unsynced invoices (excluding settlements — they're internal closing records)
    const { data: invoices, error: fetchErr } = await adminClient
      .from("invoices")
      .select("id, invoice_number, zoho_sync_status, invoice_date")
      .eq("tenant_id", tenantId)
      .in("zoho_sync_status", ["pending", "failed", "not_connected"])
      .neq("invoice_type", "settlement")  // Settlements are not synced to Zoho
      .not("invoice_date", "is", null)  // Only sync invoices with an assigned date
      .order("created_at", { ascending: true })
      .limit(100); // cap to avoid timeout

    if (fetchErr) {
      return new Response(
        JSON.stringify({ error: fetchErr.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!invoices || invoices.length === 0) {
      return new Response(
        JSON.stringify({ total: 0, synced: 0, failed: 0, errors: [] }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const results = {
      total: invoices.length,
      synced: 0,
      failed: 0,
      errors: [] as Array<{ invoice_number: string; error: string }>,
    };

    // Sync sequentially with a small delay to respect rate limits (100/min)
    for (const invoice of invoices) {
      try {
        const syncResp = await fetch(`${supabaseUrl}/functions/v1/zoho-sync-invoice`, {
          method: "POST",
          headers: {
            Authorization: authHeader,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ tenantId, invoiceId: invoice.id }),
        });

        const syncData = await syncResp.json();

        if (syncResp.ok && !syncData.error) {
          results.synced++;
        } else {
          results.failed++;
          results.errors.push({
            invoice_number: invoice.invoice_number,
            error: syncData.error || `Status ${syncResp.status}`,
          });
        }
      } catch (err) {
        results.failed++;
        results.errors.push({
          invoice_number: invoice.invoice_number,
          error: err.message || "Unknown error",
        });
      }

      // Rate limit: ~600ms delay between calls (100 calls/min)
      if (invoices.indexOf(invoice) < invoices.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 650));
      }
    }

    return new Response(JSON.stringify(results), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("zoho-bulk-sync error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
