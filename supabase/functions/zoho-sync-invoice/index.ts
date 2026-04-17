import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const MAX_RETRIES = 3;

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
 * Parse number strings safely across locales (e.g. 1,234.56 or 1.234,56).
 */
function parseLocalizedNumber(value: string): number {
  if (!value) return NaN;

  let str = String(value).trim();
  str = str.replace(/[¤$€£¥\s]/g, "");

  const lastComma = str.lastIndexOf(",");
  const lastDot = str.lastIndexOf(".");
  const isCommaDecimal = lastComma > lastDot;

  if (isCommaDecimal) {
    str = str.replace(/\./g, "");
    str = str.replace(",", ".");
  } else {
    str = str.replace(/,/g, "");
  }

  const parsed = Number(str);
  return Number.isFinite(parsed) ? parsed : NaN;
}

/**
 * Parses line items from invoice notes field.
 * Notes format: "Item A: 10.00; Item B: 20.00"
 */
function parseLineItems(
  invoice: any
): Array<{ name: string; description: string; rate: number; quantity: number }> {
  const items: Array<{ name: string; description: string; rate: number; quantity: number }> = [];

  // Try to parse from notes (semicolon-separated line items on the first line)
  if (invoice.notes) {
    // Use only the first line (before any newline or "---" separator) for parsing
    const firstLine = invoice.notes.split("\n")[0].split("---")[0].trim();
    const parts = firstLine.split(";").map((s: string) => s.trim()).filter(Boolean);
    for (const part of parts) {
      const colonIdx = part.lastIndexOf(":");
      if (colonIdx > 0) {
        const desc = part.substring(0, colonIdx).trim();
        const amount = parseLocalizedNumber(part.substring(colonIdx + 1).trim());
        if (!isNaN(amount) && desc) {
          items.push({ name: desc, description: `${invoice.invoice_type} — ${desc}`, rate: amount, quantity: 1 });
        }
      }
    }
  }

  // If notes-parsed items don't match pre-tax subtotal, normalize them proportionally
  // Use total - tax + discount as the target to be resilient against subtotal storage bugs
  if (items.length > 0) {
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const positiveSum = items.filter((i) => i.rate > 0).reduce((sum, i) => sum + i.rate, 0);
    const totalAmt = Number(invoice.total_amount || 0);
    const taxAmt = Number(invoice.tax_amount || 0);
    const discountAmt = Number(invoice.discount_amount || 0);
    const targetSubtotal = round2(totalAmt + discountAmt - taxAmt);

    if (positiveSum > 0 && targetSubtotal > 0 && Math.abs(positiveSum - targetSubtotal) > 0.01) {
      const scale = targetSubtotal / positiveSum;
      items.forEach((item) => {
        if (item.rate > 0) item.rate = round2(item.rate * scale);
      });
      // Absorb rounding drift
      const adjusted = items.filter((i) => i.rate > 0).reduce((sum, i) => sum + i.rate, 0);
      const drift = round2(targetSubtotal - adjusted);
      if (Math.abs(drift) >= 0.01) {
        for (let i = items.length - 1; i >= 0; i--) {
          if (items[i].rate > 0) { items[i].rate = round2(items[i].rate + drift); break; }
        }
      }
    }
  }

  // Fallback: single line item with pre-tax amount
  // Always derive pre-tax base from total_amount - tax_amount to be resilient
  // against cases where subtotal was stored incorrectly (e.g. including tax)
  if (items.length === 0) {
    const totalAmt = Number(invoice.total_amount || 0);
    const taxAmt = Number(invoice.tax_amount || 0);
    const discountAmt = Number(invoice.discount_amount || 0);
    // Pre-tax, pre-discount base: total + discount - tax
    const preTaxBase = totalAmt + discountAmt - taxAmt;
    items.push({
      name: `Invoice ${invoice.invoice_number}`,
      description: `${invoice.invoice_type} invoice`,
      rate: Math.round(preTaxBase * 100) / 100,
      quantity: 1,
    });
  }

  // Add discount as negative line if applicable
  if (invoice.discount_amount && invoice.discount_amount > 0) {
    items.push({
      name: "Discount",
      description: "Applied discount",
      rate: -invoice.discount_amount,
      quantity: 1,
    });
  }

  return items;
}

/**
 * Retries a fetch call up to maxRetries times on failure.
 */
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries: number = MAX_RETRIES
): Promise<Response> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const resp = await fetch(url, options);
      // Don't retry on 4xx client errors (except 429 rate limit)
      if (resp.ok || (resp.status >= 400 && resp.status < 500 && resp.status !== 429)) {
        return resp;
      }
      // Retry on 5xx or 429
      if (attempt < maxRetries - 1) {
        const delay = Math.min(1000 * Math.pow(2, attempt), 5000);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      return resp;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries - 1) {
        const delay = Math.min(1000 * Math.pow(2, attempt), 5000);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError || new Error("Max retries exceeded");
}

async function deleteZohoInvoicePayments(
  booksBaseUrl: string,
  orgParam: string,
  zohoHeaders: Record<string, string>,
  zohoInvoiceId: string
): Promise<{ removed: number; total: number; errors: string[] }> {
  const errors: string[] = [];

  const listResp = await fetchWithRetry(
    `${booksBaseUrl}/v3/invoices/${zohoInvoiceId}/payments?${orgParam}`,
    { method: "GET", headers: zohoHeaders }
  );

  let listData: any = {};
  try {
    listData = await listResp.json();
  } catch {
    listData = {};
  }

  if (!listResp.ok || listData.code !== 0) {
    return {
      removed: 0,
      total: 0,
      errors: [listData.message || `Failed to fetch invoice payments (HTTP ${listResp.status})`],
    };
  }

  const payments = Array.isArray(listData.payments) ? listData.payments : [];
  let removed = 0;

  for (const payment of payments) {
    const paymentId = payment?.payment_id;
    if (!paymentId) continue;

    try {
      const delResp = await fetchWithRetry(
        `${booksBaseUrl}/v3/invoices/${zohoInvoiceId}/payments/${paymentId}?${orgParam}`,
        { method: "DELETE", headers: zohoHeaders }
      );

      let delData: any = {};
      try {
        delData = await delResp.json();
      } catch {
        delData = {};
      }

      if (delResp.ok && delData.code === 0) {
        removed += 1;
      } else {
        errors.push(delData.message || `Failed to delete payment ${paymentId} (HTTP ${delResp.status})`);
      }
    } catch (err) {
      errors.push(`Failed to delete payment ${paymentId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { removed, total: payments.length, errors };
}

/**
 * Zoho Sync Invoice Edge Function
 *
 * Syncs a single invoice to Zoho Books.
 * - Upserts the client as a Zoho contact first
 * - Creates or updates the invoice in Zoho Books
 * - Records payment if invoice is paid
 *
 * POST body: { tenantId, invoiceId }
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
    const { tenantId, invoiceId } = body;

    if (!tenantId || !invoiceId) {
      return new Response(
        JSON.stringify({ error: "tenantId and invoiceId are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get valid Zoho token via token-refresh function
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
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
      return new Response(JSON.stringify(tokenData), {
        status: tokenResp.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { access_token, organization_id, books_base_url } = tokenData;

    // Fetch invoice with client data using service role
    const adminClient = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch tenant's zoho_export_currency
    const { data: tenantRow, error: tenantErr } = await adminClient
      .from("tenants")
      .select("zoho_export_currency")
      .eq("id", tenantId)
      .single();

    const zohoExportCurrency = tenantRow?.zoho_export_currency;

    if (!zohoExportCurrency) {
      return new Response(
        JSON.stringify({ error: "Zoho export currency has not been configured by the platform administrator. Please contact support." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const [invoiceResult, itemsResult] = await Promise.all([
      adminClient.from("invoices").select("*, clients(*)").eq("id", invoiceId).single(),
      adminClient.from("invoice_items").select("*").eq("invoice_id", invoiceId).order("created_at", { ascending: true }),
    ]);

    const { data: invoice, error: invErr } = invoiceResult;
    const invoiceItems = itemsResult.data || [];

    if (invErr || !invoice) {
      return new Response(
        JSON.stringify({ error: "Invoice not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Skip settlement invoices entirely — damages/fuel are billed via dedicated invoices
    // and settlements are purely internal closing records (deposit applied/refunded).
    // Mark as synced so they disappear from the unsynced queue.
    if (invoice.invoice_type === "settlement") {
      await updateInvoiceSyncStatus(adminClient, invoiceId, "synced", "Skipped: settlement invoices are not synced to Zoho (damages and fuel are billed via dedicated invoices)");
      return new Response(
        JSON.stringify({ success: true, skipped: true, reason: "settlement" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Skip voided invoices that have been consolidated into a Final Settlement.
    // These have no line items and a notes marker; Zoho rejects them as zero-total.
    const isVoidConsolidated =
      typeof invoice.notes === "string" &&
      /voided\s*[—-]\s*consolidated/i.test(invoice.notes) &&
      invoiceItems.length === 0;
    if (isVoidConsolidated) {
      await updateInvoiceSyncStatus(adminClient, invoiceId, "synced", "Skipped: invoice was voided and consolidated into a Final Settlement");
      return new Response(
        JSON.stringify({ success: true, skipped: true, reason: "voided_consolidated" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // For sale invoices, fetch vehicle details for line item description
    let saleVehicleDesc = "";
    if (invoice.invoice_type === "sale" && invoice.vehicle_id) {
      const { data: vehicleData } = await adminClient
        .from("vehicles")
        .select("license_plate, car_models(brand, model)")
        .eq("id", invoice.vehicle_id)
        .single();
      if (vehicleData) {
        const cm = vehicleData.car_models as any;
        saleVehicleDesc = cm ? `${cm.brand} ${cm.model} (${vehicleData.license_plate})` : vehicleData.license_plate || "";
      }
    }

    // Fetch tenant's base currency and exchange rates from business_settings
    const { data: bizSettings } = await adminClient
      .from("business_settings")
      .select("key, value")
      .eq("tenant_id", tenantId)
      .in("key", ["currency", "dual_currency_enabled", "dual_currency_code", `exchange_rate_${zohoExportCurrency}`, "zoho_tax_name", "rates_include_tax"]);

    const tenantBaseCurrency = bizSettings?.find((s: any) => s.key === "currency")?.value || "EUR";
    const dualEnabled = bizSettings?.find((s: any) => s.key === "dual_currency_enabled")?.value === "true";
    const dualCode = bizSettings?.find((s: any) => s.key === "dual_currency_code")?.value || "";

    // Determine conversion factor
    let conversionRate = 1; // default: no conversion when export currency === base currency

    if (zohoExportCurrency === tenantBaseCurrency) {
      // Export in base currency — amounts used as-is
      conversionRate = 1;
    } else if (dualEnabled && dualCode === zohoExportCurrency) {
      // Export in secondary currency — convert using configured exchange rate
      const rateSetting = bizSettings?.find((s: any) => s.key === `exchange_rate_${zohoExportCurrency}`)?.value;
      const rate = rateSetting ? parseFloat(rateSetting) : 0;
      if (!rate || rate <= 0) {
        await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", `No exchange rate configured for ${zohoExportCurrency}. Cannot convert invoice amounts for Zoho export.`);
        return new Response(
          JSON.stringify({ error: `No exchange rate configured for ${zohoExportCurrency}. Cannot convert invoice amounts for Zoho export.` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      conversionRate = rate;
    } else {
      // Export currency is neither base nor secondary — block
      await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", "Invoice currency does not match the configured Zoho export currency. Please check your invoice or contact your platform administrator.");
      return new Response(
        JSON.stringify({ error: "Invoice currency does not match the configured Zoho export currency. Please check your invoice or contact your platform administrator." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const client = invoice.clients;
    // Sale invoices may not have a real client — skip Zoho sync for those
    if (!client) {
      if (invoice.invoice_type === "sale") {
        // Sale invoices without a client can't be synced to Zoho — mark as not_connected (no error)
        await updateInvoiceSyncStatus(adminClient, invoiceId, "not_connected", null);
        return new Response(
          JSON.stringify({ message: "Sale invoice has no client — Zoho sync skipped", skipped: true }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ error: "Client not found for this invoice" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const zohoHeaders = {
      Authorization: `Zoho-oauthtoken ${access_token}`,
      "Content-Type": "application/json",
    };
    const orgParam = `organization_id=${organization_id}`;

    // Step 1: Ensure client exists as Zoho contact
    let zohoContactId = client.zoho_contact_id;

    if (!zohoContactId) {
      // Call zoho-sync-contact to handle contact creation
      const contactResp = await fetch(`${supabaseUrl}/functions/v1/zoho-sync-contact`, {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tenantId, clientId: client.id }),
      });
      const contactData = await contactResp.json();

      if (!contactResp.ok || contactData.error) {
        console.error("Contact sync failed:", contactData);
        if (isZohoRateLimitError(contactResp.status, contactData)) {
          await updateInvoiceSyncStatus(adminClient, invoiceId, "pending", contactData.details || contactData.error || "Zoho rate limit reached");
          return new Response(
            JSON.stringify({ error: "Zoho rate limit reached", details: contactData.details || contactData.error, retryable: true }),
            { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", contactData.error || "Contact sync failed");
        return new Response(
          JSON.stringify({ error: "Failed to sync contact to Zoho", details: contactData }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      zohoContactId = contactData.zoho_contact_id;
    }

    // Step 2: Create or update the invoice in Zoho
    // Get Zoho tax configuration
    const configuredZohoTaxName = (bizSettings?.find((s: any) => s.key === "zoho_tax_name")?.value || "").trim();

    let zohoTaxId: string | null = null;

    if (configuredZohoTaxName) {
      const taxResp = await fetchWithRetry(
        `${books_base_url}/v3/settings/taxes?${orgParam}`,
        { method: "GET", headers: zohoHeaders }
      );
      const taxData = await taxResp.json();

      if (!taxResp.ok || taxData.code !== 0) {
        await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", taxData.message || "Failed to load Zoho taxes");
        return new Response(
          JSON.stringify({ error: "Failed to load Zoho taxes", details: taxData.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const taxes = Array.isArray(taxData.taxes) ? taxData.taxes : [];
      const normalized = configuredZohoTaxName.toLowerCase();
      const matchedTax =
        taxes.find((t: any) => String(t.tax_name || "").toLowerCase() === normalized) ||
        taxes.find((t: any) => String(t.tax_name || "").toLowerCase().includes(normalized) || normalized.includes(String(t.tax_name || "").toLowerCase()));

      if (!matchedTax?.tax_id) {
        await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", `Zoho tax '${configuredZohoTaxName}' not found. Use the exact tax name from Zoho Tax settings.`);
        return new Response(
          JSON.stringify({ error: `Zoho tax '${configuredZohoTaxName}' not found. Use the exact tax name from Zoho Tax settings.` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      zohoTaxId = matchedTax.tax_id;
    }

    // Determine if this is a settlement invoice and if rates include tax
    const isSettlement = invoice.invoice_type === "settlement";
    const ratesIncludeTax = bizSettings?.find((s: any) => s.key === "rates_include_tax")?.value === "true";
    const invoiceTaxAmount = Number(invoice.tax_amount || 0);

    // For settlements: use subtotal + tax (gross charges) as the Zoho invoice total,
    // NOT total_amount (which is net after deposit deduction).
    // The deposit_applied will be recorded as a separate payment.
    const effectiveInvoice = isSettlement
      ? {
          ...invoice,
          // Override total_amount to gross charges (subtotal + tax) so Zoho sees the full income
          total_amount: Number(invoice.subtotal || 0) + Number(invoice.tax_amount || 0),
        }
      : invoice;

    // Build line items — prefer structured invoice_items, fall back to notes parsing
    let rawItems: Array<{ name: string; description: string; rate: number; quantity: number; is_taxable: boolean }>;

    if (invoiceItems.length > 0) {
      // Use structured invoice_items (preferred)
      rawItems = invoiceItems
        .filter((item: any) => item.line_type !== 'tax' && item.line_type !== 'deposit')
        .map((item: any) => ({
          name: item.description,
          description: item.description,
          rate: Number(item.unit_amount || item.total_amount || 0),
          quantity: Number(item.quantity || 1),
          is_taxable: item.is_taxable !== false && (item.line_type === 'rental' || item.line_type === 'extra'),
        }));
    } else {
      // Fallback: parse from notes field (legacy invoices)
      rawItems = parseLineItems(effectiveInvoice).map(item => ({
        ...item,
        is_taxable: true, // legacy items default to taxable
      }));
    }

    // For settlements: rental items are stored at tax-inclusive amounts (carried forward from
    // rentalInvoice.total_amount). We need to send pre-tax rates to Zoho with is_inclusive_tax: false.
    // Derive the tax rate from invoice data to back-calculate.
    const settlementTaxRate = isSettlement && invoiceTaxAmount > 0 && Number(invoice.subtotal || 0) > 0
      ? (invoiceTaxAmount / (Number(invoice.subtotal || 0) - invoiceTaxAmount)) * 100
      : 0;

    const lineItems = rawItems.map((item) => {
      let rate = item.rate;
      
      // For settlement taxable items, convert from tax-inclusive to pre-tax rate
      // since settlement rental amounts already include tax
      if (isSettlement && item.is_taxable && zohoTaxId && settlementTaxRate > 0 && rate > 0) {
        rate = rate / (1 + settlementTaxRate / 100);
        rate = Math.round(rate * 100) / 100;
      }

      const mapped: Record<string, unknown> = {
        name: item.name,
        description: item.description,
        rate: Math.round(rate * conversionRate * 100) / 100,
        quantity: item.quantity,
      };
      // Only apply tax to taxable items (rental + extras)
      if (zohoTaxId && item.rate > 0 && invoiceTaxAmount > 0 && item.is_taxable) {
        mapped.tax_id = zohoTaxId;
      }
      return mapped;
    });

    // Send as tax-exclusive rates with tax calculated on top
    // Normalize to YYYY-MM-DD (Postgres date columns may serialize with time component)
    const toDateOnly = (d: string | null | undefined): string | null => {
      if (!d) return null;
      const s = String(d);
      return s.length >= 10 ? s.substring(0, 10) : s;
    };
    const invoiceDate = toDateOnly(invoice.invoice_date) || toDateOnly(invoice.created_at) || new Date().toISOString().split("T")[0];
    // Zoho requires due_date > invoice_date. If invalid, bump to invoice_date + 1 day.
    let dueDate: string | undefined = toDateOnly(invoice.due_date) || undefined;
    if (!dueDate || dueDate <= invoiceDate) {
      const d = new Date(invoiceDate + "T00:00:00Z");
      d.setUTCDate(d.getUTCDate() + 1);
      dueDate = d.toISOString().split("T")[0];
    }
    const invoicePayload: Record<string, unknown> = {
      customer_id: zohoContactId,
      invoice_number: invoice.invoice_number,
      currency_code: zohoExportCurrency,
      date: invoiceDate,
      due_date: dueDate,
      line_items: lineItems,
      notes: invoice.notes || undefined,
      reference_number: invoice.invoice_number,
      is_inclusive_tax: false,
    };
    console.log(`[zoho-sync] invoice=${invoice.invoice_number} date=${invoiceDate} due=${dueDate} raw_due=${invoice.due_date} raw_inv=${invoice.invoice_date}`);


    let zohoInvoiceId = invoice.zoho_invoice_id;
    let skipPaymentRecording = false;
    let replacementSyncWarning: string | null = null;

    if (zohoInvoiceId) {
      // Update existing — remove invoice_number fields that Zoho rejects when auto-numbering is on
      const updatePayload = { ...invoicePayload };
      delete updatePayload.invoice_number;
      delete updatePayload.reference_number;

      const sendUpdateRequest = async () => {
        const resp = await fetchWithRetry(
          `${books_base_url}/v3/invoices/${zohoInvoiceId}?${orgParam}&ignore_auto_number_generation=true`,
          {
            method: "PUT",
            headers: zohoHeaders,
            body: JSON.stringify({ ...updatePayload, reason: "Updated from SuaveCars" }),
          }
        );

        let data: any = {};
        try {
          data = await resp.json();
        } catch {
          data = {};
        }

        return { resp, data };
      };

      let { resp: updateResp, data: updateData } = await sendUpdateRequest();
      let paymentCleanupErrors: string[] = [];

      if ((!updateResp.ok || updateData.code !== 0) && updateData.code === 110701) {
        console.warn("Zoho requires reason for sent invoice update, already provided");
      }

      // Error 4022: payments exceed new invoice total.
      // Recovery strategy:
      // 1) Remove existing payments on this Zoho invoice
      // 2) Retry invoice update
      // 3) If still blocked, try void + recreate
      if ((!updateResp.ok || updateData.code !== 0) && updateData.code === 4022) {
        console.log("Zoho error 4022: trying payment cleanup before retrying invoice update...");

        try {
          const cleanup = await deleteZohoInvoicePayments(books_base_url, orgParam, zohoHeaders, zohoInvoiceId);
          paymentCleanupErrors = cleanup.errors;

          if (cleanup.total > 0) {
            console.log(`Zoho payment cleanup: removed ${cleanup.removed}/${cleanup.total} payment(s) for invoice ${zohoInvoiceId}`);
          }
          if (cleanup.errors.length > 0) {
            console.warn("Zoho payment cleanup issues:", cleanup.errors);
          }

          if (cleanup.removed > 0) {
            const retryResult = await sendUpdateRequest();
            updateResp = retryResult.resp;
            updateData = retryResult.data;
          }
        } catch (cleanupErr) {
          paymentCleanupErrors = [cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)];
          console.warn("Zoho payment cleanup failed:", paymentCleanupErrors);
        }

        if ((!updateResp.ok || updateData.code !== 0) && updateData.code === 4022) {
          console.log("Zoho error 4022 persists after cleanup. Trying void + recreate fallback...");
          try {
            const voidResp = await fetchWithRetry(
              `${books_base_url}/v3/invoices/${zohoInvoiceId}/status/void?${orgParam}`,
              { method: "POST", headers: zohoHeaders }
            );

            let voidData: any = {};
            try {
              voidData = await voidResp.json();
            } catch {
              voidData = {};
            }

            console.log(`Voided Zoho invoice ${zohoInvoiceId}:`, voidResp.status, JSON.stringify(voidData));

            if (voidResp.ok && voidData.code === 0) {
              const freshPayload = { ...invoicePayload };
              delete freshPayload.invoice_number;
              delete freshPayload.reference_number;

              const freshResp = await fetchWithRetry(
                `${books_base_url}/v3/invoices?${orgParam}`,
                { method: "POST", headers: zohoHeaders, body: JSON.stringify(freshPayload) }
              );
              const freshData = await freshResp.json();

              if (freshResp.ok && freshData.code === 0) {
                zohoInvoiceId = freshData.invoice.invoice_id;
                try {
                  await fetchWithRetry(
                    `${books_base_url}/v3/invoices/${zohoInvoiceId}/status/sent?${orgParam}`,
                    { method: "POST", headers: zohoHeaders }
                  );
                } catch {
                  // non-fatal
                }

                updateResp = freshResp;
                updateData = freshData;
              } else {
                console.error("Failed to re-create invoice after voiding:", freshData);
                updateResp = freshResp;
                updateData = freshData;
              }
            }
          } catch (voidErr) {
            console.error("Failed to void Zoho invoice for re-creation:", voidErr);
          }
        }

        // Last-resort fallback: if 4022 still persists (often due insufficient permission
        // to delete payments), create a replacement invoice so sync can proceed.
        if ((!updateResp.ok || updateData.code !== 0) && updateData.code === 4022) {
          console.warn("Zoho 4022 unresolved; creating replacement invoice without voiding original invoice.");
          try {
            const replacementPayload = { ...invoicePayload };
            delete replacementPayload.invoice_number;
            delete replacementPayload.reference_number;

            const replacementResp = await fetchWithRetry(
              `${books_base_url}/v3/invoices?${orgParam}`,
              { method: "POST", headers: zohoHeaders, body: JSON.stringify(replacementPayload) }
            );
            const replacementData = await replacementResp.json();

            if (replacementResp.ok && replacementData.code === 0) {
              zohoInvoiceId = replacementData.invoice.invoice_id;
              skipPaymentRecording = true;
              replacementSyncWarning = "A replacement invoice was created because Zoho rejected updates to the original paid invoice (4022). Please archive/adjust the original invoice manually in Zoho.";

              try {
                await fetchWithRetry(
                  `${books_base_url}/v3/invoices/${zohoInvoiceId}/status/sent?${orgParam}`,
                  { method: "POST", headers: zohoHeaders }
                );
              } catch {
                // non-fatal
              }

              updateResp = replacementResp;
              updateData = replacementData;
            } else {
              updateResp = replacementResp;
              updateData = replacementData;
            }
          } catch (replacementErr) {
            console.error("Failed to create replacement invoice for unresolved 4022:", replacementErr);
          }
        }
      }

      if (!updateResp.ok || updateData.code !== 0) {
        console.error("Zoho invoice update failed:", updateData);
        const syncError = paymentCleanupErrors.length > 0
          ? `${updateData.message || "Invoice update failed"}. Payment cleanup errors: ${paymentCleanupErrors.join(" | ")}`
          : updateData.message || "Invoice update failed";
        await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", syncError);
        return new Response(
          JSON.stringify({ error: "Failed to update invoice in Zoho", details: syncError }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else {
      // Create new
      let createResp = await fetchWithRetry(
        `${books_base_url}/v3/invoices?${orgParam}`,
        {
          method: "POST",
          headers: zohoHeaders,
          body: JSON.stringify(invoicePayload),
        }
      );
      let createData = await createResp.json();

      // Zoho code 4097: invoice numbering mode mismatch (auto-numbering enabled in Zoho)
      // Fallback: retry without custom invoice_number/reference_number so Zoho can auto-generate.
      if ((!createResp.ok || createData.code !== 0) && createData?.code === 4097) {
        const fallbackPayload = { ...invoicePayload };
        delete fallbackPayload.invoice_number;
        delete fallbackPayload.reference_number;

        createResp = await fetchWithRetry(
          `${books_base_url}/v3/invoices?${orgParam}`,
          {
            method: "POST",
            headers: zohoHeaders,
            body: JSON.stringify(fallbackPayload),
          }
        );
        createData = await createResp.json();
      }

      if (!createResp.ok || createData.code !== 0) {
        console.error("Zoho invoice creation failed:", createData);
        if (isZohoRateLimitError(createResp.status, createData)) {
          await updateInvoiceSyncStatus(adminClient, invoiceId, "pending", createData.message || "Zoho rate limit reached");
          return new Response(
            JSON.stringify({ error: "Zoho rate limit reached", details: createData.message, retryable: true }),
            { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", createData.message || "Invoice creation failed");
        return new Response(
          JSON.stringify({ error: "Failed to create invoice in Zoho", details: createData.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      zohoInvoiceId = createData.invoice.invoice_id;

      // Mark as "Sent" so payments can be recorded (Zoho rejects payments on Draft invoices)
      try {
        await fetchWithRetry(
          `${books_base_url}/v3/invoices/${zohoInvoiceId}/status/sent?${orgParam}`,
          { method: "POST", headers: zohoHeaders }
        );
      } catch {
        console.warn("Failed to mark invoice as Sent (non-fatal)");
      }
    }

    // Fetch the Zoho invoice details (number + balance for payment recording)
    let zohoInvoiceNumber: string | null = null;
    let zohoBalance: number | null = null;
    try {
      const detailResp = await fetchWithRetry(
        `${books_base_url}/v3/invoices/${zohoInvoiceId}?${orgParam}`,
        { method: "GET", headers: zohoHeaders }
      );
      const detailData = await detailResp.json();
      if (detailResp.ok && detailData.code === 0) {
        zohoInvoiceNumber = detailData.invoice?.invoice_number || null;
        zohoBalance = detailData.invoice?.balance != null ? Number(detailData.invoice.balance) : null;
      }
    } catch {
      // Non-fatal
    }

    // Step 3: Record payments
    // For settlements: record deposit_applied as a payment (deposit withheld = income)
    // For all invoices: record amount_paid as payment if paid
    const paymentsToRecord: Array<{ amount: number; mode: string; date: string; description?: string }> = [];

    if (isSettlement && invoice.deposit_applied && invoice.deposit_applied > 0) {
      // Deposit applied to charges counts as income/payment
      paymentsToRecord.push({
        amount: Math.round(Number(invoice.deposit_applied) * conversionRate * 100) / 100,
        mode: "cash", // deposit is typically held in cash
        date: invoice.invoice_date || invoice.created_at?.split("T")[0] || new Date().toISOString().split("T")[0],
        description: "Security deposit applied to charges",
      });
    }

    if (invoice.amount_paid && invoice.amount_paid > 0) {
      paymentsToRecord.push({
        amount: Math.round(Number(invoice.amount_paid) * conversionRate * 100) / 100,
        mode: mapPaymentMode(invoice.payment_method),
        date: invoice.paid_date || invoice.paid_at?.split("T")[0] || new Date().toISOString().split("T")[0],
      });
    }

    let paymentRecordingError: string | null = null;

    if (skipPaymentRecording) {
      console.warn("Skipping payment recording for replacement invoice to avoid duplicate payment entries.");
    } else {
      for (const pmt of paymentsToRecord) {
        // Refresh balance before each payment
        try {
          const balResp = await fetchWithRetry(
            `${books_base_url}/v3/invoices/${zohoInvoiceId}?${orgParam}`,
            { method: "GET", headers: zohoHeaders }
          );
          const balData = await balResp.json();
          if (balResp.ok && balData.code === 0) {
            zohoBalance = balData.invoice?.balance != null ? Number(balData.invoice.balance) : null;
          }
        } catch { /* non-fatal */ }

        const paymentAmount = zohoBalance != null
          ? Math.max(0, Math.min(pmt.amount, zohoBalance))
          : pmt.amount;

        if (paymentAmount <= 0) {
          console.log("Zoho invoice balance is 0 — payment already recorded, skipping");
          continue;
        }

        try {
          const paymentPayload: Record<string, unknown> = {
            customer_id: zohoContactId,
            payment_mode: pmt.mode,
            amount: paymentAmount,
            date: pmt.date,
            invoices: [{ invoice_id: zohoInvoiceId, amount_applied: paymentAmount }],
          };
          if (pmt.description) paymentPayload.description = pmt.description;

          const payResp = await fetchWithRetry(
            `${books_base_url}/v3/customerpayments?${orgParam}`,
            { method: "POST", headers: zohoHeaders, body: JSON.stringify(paymentPayload) }
          );
          const payData = await payResp.json();
          if (!payResp.ok || payData.code !== 0) {
            const errMsg = payData?.message || `HTTP ${payResp.status}`;
            console.error("Zoho payment recording failed:", payData);
            paymentRecordingError = `Payment recording failed: ${errMsg}`;
          }
        } catch (payErr) {
          console.error("Payment recording error:", payErr);
          paymentRecordingError = `Payment recording error: ${(payErr as Error).message || "unknown"}`;
        }
      }
    }

    // If payment recording failed, mark invoice as 'failed' so bulk sync can retry.
    // The Zoho invoice itself was created successfully (we keep zoho_invoice_id), but the
    // payment side did not register, leaving an incorrect open balance in Zoho.
    if (paymentRecordingError) {
      await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", paymentRecordingError, zohoInvoiceId, zohoInvoiceNumber || undefined);

      return new Response(
        JSON.stringify({
          success: false,
          error: paymentRecordingError,
          zoho_invoice_id: zohoInvoiceId,
          zoho_contact_id: zohoContactId,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Update invoice with sync status
    await updateInvoiceSyncStatus(adminClient, invoiceId, "synced", null, zohoInvoiceId, zohoInvoiceNumber || undefined);

    // Update tenant last_sync_at
    await adminClient
      .from("tenants")
      .update({ zoho_last_sync_at: new Date().toISOString() })
      .eq("id", tenantId);

    return new Response(
      JSON.stringify({
        success: true,
        zoho_invoice_id: zohoInvoiceId,
        zoho_contact_id: zohoContactId,
        warning: replacementSyncWarning || undefined,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("zoho-sync-invoice error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

async function updateInvoiceSyncStatus(
  adminClient: ReturnType<typeof createClient>,
  invoiceId: string,
  status: string,
  error?: string | null,
  zohoInvoiceId?: string,
  zohoInvoiceNumber?: string
) {
  const updates: Record<string, unknown> = {
    zoho_sync_status: status,
    zoho_sync_error: error || null,
    zoho_synced_at: status === "synced" ? new Date().toISOString() : undefined,
  };
  if (zohoInvoiceId) updates.zoho_invoice_id = zohoInvoiceId;
  if (zohoInvoiceNumber) updates.zoho_invoice_number = zohoInvoiceNumber;

  await adminClient.from("invoices").update(updates).eq("id", invoiceId);
}
