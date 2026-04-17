import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

/**
 * Zoho Sync Payments Edge Function
 *
 * Finds all invoices for a tenant that:
 *   - are synced to Zoho (have zoho_invoice_id)
 *   - are marked paid (or partially paid) in SuaveCars (amount_paid > 0 OR deposit_applied > 0)
 *   - have NOT been recorded as paid in Zoho (no zoho_payment_id on payment_records,
 *     OR no payment_records exist while amount_paid > 0)
 *
 * For each, calls zoho-record-payment to push the missing payment to Zoho Books.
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

    // Find candidate invoices: synced to Zoho, with money paid, but missing Zoho payment id
    // Excludes settlements — they're internal closing records, not synced to Zoho
    const { data: invoices, error: fetchErr } = await adminClient
      .from("invoices")
      .select("id, invoice_number, amount_paid, deposit_applied, zoho_invoice_id, payment_status")
      .eq("tenant_id", tenantId)
      .neq("invoice_type", "settlement")
      .not("zoho_invoice_id", "is", null)
      .in("payment_status", ["paid", "partial"])
      .or("amount_paid.gt.0,deposit_applied.gt.0")
      .order("created_at", { ascending: true })
      .limit(200);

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

    // Filter: only those where no payment_record has a zoho_payment_id yet
    const invoiceIds = invoices.map((i) => i.id);
    const { data: existingPayments, error: payErr } = await adminClient
      .from("payment_records")
      .select("invoice_id, zoho_payment_id")
      .in("invoice_id", invoiceIds)
      .not("zoho_payment_id", "is", null);

    if (payErr) {
      return new Response(
        JSON.stringify({ error: payErr.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const invoicesWithZohoPayment = new Set(
      (existingPayments || []).map((p) => p.invoice_id)
    );

    const candidates = invoices.filter((inv) => !invoicesWithZohoPayment.has(inv.id));

    if (candidates.length === 0) {
      return new Response(
        JSON.stringify({ total: 0, synced: 0, failed: 0, errors: [] }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const results = {
      total: candidates.length,
      synced: 0,
      failed: 0,
      errors: [] as Array<{ invoice_number: string; error: string }>,
    };

    // Sequentially call zoho-record-payment for each candidate, with rate limiting
    for (let i = 0; i < candidates.length; i++) {
      const invoice = candidates[i];
      try {
        const resp = await fetch(`${supabaseUrl}/functions/v1/zoho-record-payment`, {
          method: "POST",
          headers: {
            Authorization: authHeader,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ tenantId, invoiceId: invoice.id }),
        });

        const data = await resp.json();
        if (resp.ok && !data.error && data.success !== false) {
          results.synced++;
        } else {
          results.failed++;
          results.errors.push({
            invoice_number: invoice.invoice_number,
            error: data.error || `Status ${resp.status}`,
          });
        }
      } catch (err) {
        results.failed++;
        results.errors.push({
          invoice_number: invoice.invoice_number,
          error: (err as Error).message || "Unknown error",
        });
      }

      // Rate limit: ~650ms delay between calls (~92 calls/min, under Zoho's 100/min)
      if (i < candidates.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 650));
      }
    }

    return new Response(JSON.stringify(results), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("zoho-sync-payments error:", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message || "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
