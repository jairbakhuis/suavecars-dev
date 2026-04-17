import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function isZohoRateLimitError(status: number, data: any): boolean {
  return status === 429 || data?.code === 45 || String(data?.message || data?.details || "").toLowerCase().includes("maximum call rate limit");
}

/**
 * Maps SuaveCars payment methods to Zoho Books payment modes.
 */
function mapPaymentMode(method: string | null): string {
  if (!method) return "cash";
  const lower = method.toLowerCase().trim();
  if (lower.includes("credit") || lower.includes("card") || lower.includes("pin")) return "creditcard";
  if (lower.includes("bank") || lower.includes("transfer") || lower.includes("wire")) return "bank_transfer";
  if (lower.includes("check") || lower.includes("cheque")) return "check";
  if (lower.includes("paypal")) return "paypal";
  if (lower.includes("stripe")) return "stripe";
  return "cash";
}

/**
 * Zoho Record Payment Edge Function
 *
 * Records a customer payment in Zoho Books for a paid invoice.
 * If the invoice doesn't have a zoho_invoice_id, it first syncs the invoice.
 * Supports syncing individual payment_records when paymentRecordId is provided.
 *
 * POST body: { tenantId, invoiceId, paymentRecordId? }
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
    const { tenantId, invoiceId, paymentRecordId } = body;

    if (!tenantId || !invoiceId) {
      return new Response(
        JSON.stringify({ error: "tenantId and invoiceId are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const adminClient = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch invoice
    const { data: invoice, error: invErr } = await adminClient
      .from("invoices")
      .select("*, clients(*)")
      .eq("id", invoiceId)
      .single();

    if (invErr || !invoice) {
      return new Response(
        JSON.stringify({ error: "Invoice not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // If syncing a specific payment record, fetch it
    let paymentRecord: any = null;
    if (paymentRecordId) {
      const { data: pr, error: prErr } = await adminClient
        .from("payment_records")
        .select("*")
        .eq("id", paymentRecordId)
        .single();
      if (prErr || !pr) {
        return new Response(
          JSON.stringify({ error: "Payment record not found" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      paymentRecord = pr;
    }

    // Only record payment if invoice is paid or has payment records
    if (!paymentRecord && (invoice.payment_status !== "paid" || !invoice.amount_paid || invoice.amount_paid <= 0)) {
      return new Response(
        JSON.stringify({ error: "Invoice is not paid or has no amount_paid" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Block sync if invoice is overpaid (data anomaly that needs human review)
    // Without this guard, Zoho will reject the payment or apply a wrong amount.
    const invoiceTotal = Number(invoice.total_amount || 0);
    const invoiceAmountPaid = Number(invoice.amount_paid || 0);
    if (!paymentRecord && invoiceAmountPaid > invoiceTotal + 0.01) {
      const overpaidBy = (invoiceAmountPaid - invoiceTotal).toFixed(2);
      const errorMsg = `Overpayment detected: amount paid (${invoiceAmountPaid.toFixed(2)}) exceeds invoice total (${invoiceTotal.toFixed(2)}) by ${overpaidBy}. Please review and adjust before syncing to Zoho.`;
      await updateSyncStatus(adminClient, invoiceId, "failed", errorMsg, paymentRecordId);
      return new Response(
        JSON.stringify({ error: errorMsg, overpayment: true }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Determine conversion factor to Zoho export currency
    const { data: tenantRow } = await adminClient
      .from("tenants")
      .select("zoho_export_currency")
      .eq("id", tenantId)
      .single();

    const zohoExportCurrency = tenantRow?.zoho_export_currency;
    if (!zohoExportCurrency) {
      await updateSyncStatus(adminClient, invoiceId, "failed", "Zoho export currency is not configured for this tenant", paymentRecordId);
      return new Response(
        JSON.stringify({ error: "Zoho export currency is not configured for this tenant" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: bizSettings } = await adminClient
      .from("business_settings")
      .select("key, value")
      .eq("tenant_id", tenantId)
      .in("key", ["currency", "dual_currency_enabled", "dual_currency_code", `exchange_rate_${zohoExportCurrency}`]);

    const tenantBaseCurrency = bizSettings?.find((s: any) => s.key === "currency")?.value || "EUR";
    const dualEnabled = bizSettings?.find((s: any) => s.key === "dual_currency_enabled")?.value === "true";
    const dualCode = bizSettings?.find((s: any) => s.key === "dual_currency_code")?.value || "";

    let conversionRate = 1;
    if (zohoExportCurrency === tenantBaseCurrency) {
      conversionRate = 1;
    } else if (dualEnabled && dualCode === zohoExportCurrency) {
      const rateSetting = bizSettings?.find((s: any) => s.key === `exchange_rate_${zohoExportCurrency}`)?.value;
      const rate = rateSetting ? parseFloat(rateSetting) : 0;
      if (!rate || rate <= 0) {
        await updateSyncStatus(adminClient, invoiceId, "failed", `No exchange rate configured for ${zohoExportCurrency}`, paymentRecordId);
        return new Response(
          JSON.stringify({ error: `No exchange rate configured for ${zohoExportCurrency}` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      conversionRate = rate;
    } else {
      await updateSyncStatus(adminClient, invoiceId, "failed", "Invoice currency does not match the configured Zoho export currency", paymentRecordId);
      return new Response(
        JSON.stringify({ error: "Invoice currency does not match the configured Zoho export currency" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // If no zoho_invoice_id, sync the invoice first
    let zohoInvoiceId = invoice.zoho_invoice_id;
    if (!zohoInvoiceId) {
      console.log("No zoho_invoice_id found, syncing invoice first...");
      const syncResp = await fetch(`${supabaseUrl}/functions/v1/zoho-sync-invoice`, {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tenantId, invoiceId }),
      });
      const syncData = await syncResp.json();

      if (!syncResp.ok || syncData.error) {
        if (isZohoRateLimitError(syncResp.status, syncData)) {
          await updateSyncStatus(adminClient, invoiceId, "pending", syncData.details || syncData.error || "Zoho rate limit reached", paymentRecordId);
          return new Response(
            JSON.stringify({ error: "Zoho rate limit reached", details: syncData.details || syncData.error, retryable: true }),
            { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        await updateSyncStatus(adminClient, invoiceId, "failed", syncData.error || "Failed to sync invoice before recording payment", paymentRecordId);
        return new Response(
          JSON.stringify({ error: "Failed to sync invoice to Zoho before recording payment", details: syncData }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      zohoInvoiceId = syncData.zoho_invoice_id;
    }

    if (!zohoInvoiceId) {
      await updateSyncStatus(adminClient, invoiceId, "failed", "No Zoho invoice ID available after sync", paymentRecordId);
      return new Response(
        JSON.stringify({ error: "No Zoho invoice ID available" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get valid Zoho token
    const tokenResp = await fetch(`${supabaseUrl}/functions/v1/zoho-token-refresh`, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ tenantId }),
    });
    const tokenData = await tokenResp.json();

    if (!tokenResp.ok || tokenData.error) {
      await updateSyncStatus(adminClient, invoiceId, "failed", tokenData.error || "Token refresh failed", paymentRecordId);
      return new Response(JSON.stringify(tokenData), {
        status: tokenResp.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { access_token, organization_id, books_base_url } = tokenData;

    const zohoHeaders = {
      Authorization: `Zoho-oauthtoken ${access_token}`,
      "Content-Type": "application/json",
    };
    const orgParam = `organization_id=${organization_id}`;

    // Get zoho_contact_id
    const client = invoice.clients;
    const zohoContactId = client?.zoho_contact_id;

    if (!zohoContactId) {
      await updateSyncStatus(adminClient, invoiceId, "failed", "Client has no Zoho contact ID", paymentRecordId);
      return new Response(
        JSON.stringify({ error: "Client has no Zoho contact ID. Sync the contact first." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Ensure the Zoho invoice is in "Sent" status (payments can't be recorded on Draft invoices)
    try {
      await fetch(
        `${books_base_url}/v3/invoices/${zohoInvoiceId}/status/sent?${orgParam}`,
        { method: "POST", headers: zohoHeaders }
      );
    } catch {
      console.warn("Failed to mark invoice as Sent (non-fatal)");
    }

    // Fetch Zoho invoice balance to avoid "amount exceeds balance" errors
    let zohoBalance: number | null = null;
    try {
      const detailResp = await fetch(
        `${books_base_url}/v3/invoices/${zohoInvoiceId}?${orgParam}`,
        { method: "GET", headers: zohoHeaders }
      );
      const detailData = await detailResp.json();
      if (detailResp.ok && detailData.code === 0) {
        zohoBalance = detailData.invoice?.balance != null ? Number(detailData.invoice.balance) : null;
      }
    } catch {
      // Non-fatal — fall back to invoice.amount_paid
    }

    // Use payment record amount if available, otherwise full invoice amount_paid
    const rawAmount = paymentRecord
      ? Number(paymentRecord.amount)
      : Number(invoice.amount_paid);
    const convertedAmount = Math.round(rawAmount * conversionRate * 100) / 100;
    const paymentAmount = zohoBalance != null
      ? Math.max(0, Math.min(convertedAmount, zohoBalance))
      : convertedAmount;

    if (paymentAmount <= 0) {
      // Already fully paid in Zoho
      await updateSyncStatus(adminClient, invoiceId, "synced", null, paymentRecordId);
      return new Response(
        JSON.stringify({ success: true, message: "Invoice already paid in Zoho" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Determine payment date
    const paymentDate = paymentRecord
      ? paymentRecord.payment_date
      : (invoice.paid_date || invoice.paid_at?.split("T")[0] || new Date().toISOString().split("T")[0]);

    const paymentMethodForZoho = paymentRecord
      ? paymentRecord.payment_method
      : invoice.payment_method;

    // Record payment
    const paymentPayload = {
      customer_id: zohoContactId,
      payment_mode: mapPaymentMode(paymentMethodForZoho),
      amount: paymentAmount,
      date: paymentDate,
      invoices: [
        {
          invoice_id: zohoInvoiceId,
          amount_applied: paymentAmount,
        },
      ],
    };

    const payResp = await fetch(
      `${books_base_url}/v3/customerpayments?${orgParam}`,
      {
        method: "POST",
        headers: zohoHeaders,
        body: JSON.stringify(paymentPayload),
      }
    );
    const payData = await payResp.json();

    if (!payResp.ok || payData.code !== 0) {
      console.error("Zoho payment recording failed:", payData);
      if (isZohoRateLimitError(payResp.status, payData)) {
        await updateSyncStatus(adminClient, invoiceId, "pending", payData.message || "Zoho rate limit reached", paymentRecordId);
        return new Response(
          JSON.stringify({ error: "Zoho rate limit reached", details: payData.message, retryable: true }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      await updateSyncStatus(adminClient, invoiceId, "failed", payData.message || "Payment recording failed", paymentRecordId);
      return new Response(
        JSON.stringify({ error: "Failed to record payment in Zoho", details: payData.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Update sync status
    if (paymentRecordId) {
      // Update individual payment record
      await adminClient
        .from("payment_records")
        .update({
          zoho_payment_id: payData.payment?.payment_id || null,
          zoho_synced_at: new Date().toISOString(),
          zoho_sync_status: "synced",
          zoho_sync_error: null,
        })
        .eq("id", paymentRecordId);

      // Also update invoice zoho_synced_at
      await adminClient
        .from("invoices")
        .update({
          zoho_sync_status: "synced",
          zoho_synced_at: new Date().toISOString(),
          zoho_sync_error: null,
        })
        .eq("id", invoiceId);
    } else {
      await updateSyncStatus(adminClient, invoiceId, "synced", null);
    }

    // Update tenant last_sync_at
    await adminClient
      .from("tenants")
      .update({ zoho_last_sync_at: new Date().toISOString() })
      .eq("id", tenantId);

    return new Response(
      JSON.stringify({
        success: true,
        payment_id: payData.payment?.payment_id,
        zoho_invoice_id: zohoInvoiceId,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("zoho-record-payment error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

async function updateSyncStatus(
  adminClient: ReturnType<typeof createClient>,
  invoiceId: string,
  status: string,
  error?: string | null,
  paymentRecordId?: string
) {
  // Only update invoice sync status if NOT syncing an individual payment record
  if (!paymentRecordId) {
    const updates: Record<string, unknown> = {
      zoho_sync_status: status,
      zoho_sync_error: error || null,
      zoho_synced_at: status === "synced" ? new Date().toISOString() : undefined,
    };
    await adminClient.from("invoices").update(updates).eq("id", invoiceId);
  }

  // Update payment record sync status
  if (paymentRecordId) {
    await adminClient
      .from("payment_records")
      .update({
        zoho_sync_status: status,
        zoho_sync_error: error || null,
        zoho_synced_at: status === "synced" ? new Date().toISOString() : undefined,
      })
      .eq("id", paymentRecordId);
  }
}
