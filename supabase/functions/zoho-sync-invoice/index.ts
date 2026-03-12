import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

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

    const client = invoice.clients;
    if (!client) {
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

    // Step 1: Upsert client as Zoho contact
    let zohoContactId = client.zoho_contact_id;

    if (!zohoContactId) {
      // Search for existing contact by email
      if (client.email) {
        const searchResp = await fetch(
          `${books_base_url}/api/v3/contacts?${orgParam}&email=${encodeURIComponent(client.email)}`,
          { headers: zohoHeaders }
        );
        const searchData = await searchResp.json();
        if (searchData.contacts?.length > 0) {
          zohoContactId = searchData.contacts[0].contact_id;
        }
      }

      if (!zohoContactId) {
        // Create new contact
        const contactPayload = {
          contact_name: `${client.first_name} ${client.last_name}`,
          contact_type: "customer",
          email: client.email || undefined,
          phone: client.phone || undefined,
          billing_address: client.address
            ? { address: client.address, city: client.city || "", country: client.country || "" }
            : undefined,
        };

        const createResp = await fetch(
          `${books_base_url}/api/v3/contacts?${orgParam}`,
          {
            method: "POST",
            headers: zohoHeaders,
            body: JSON.stringify(contactPayload),
          }
        );
        const createData = await createResp.json();

        if (!createResp.ok || createData.code !== 0) {
          console.error("Zoho contact creation failed:", createData);
          await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", createData.message || "Contact creation failed");
          return new Response(
            JSON.stringify({ error: "Failed to create contact in Zoho", details: createData.message }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        zohoContactId = createData.contact.contact_id;
      }

      // Save zoho_contact_id on the client
      await adminClient
        .from("clients")
        .update({ zoho_contact_id: zohoContactId })
        .eq("id", client.id);
    }

    // Step 2: Create or update the invoice in Zoho
    const lineItems = [
      {
        name: `Invoice ${invoice.invoice_number}`,
        description: `${invoice.invoice_type} invoice`,
        rate: invoice.subtotal || invoice.total_amount,
        quantity: 1,
      },
    ];

    // If there's a discount, add as negative line
    if (invoice.discount_amount && invoice.discount_amount > 0) {
      lineItems.push({
        name: "Discount",
        description: "Applied discount",
        rate: -invoice.discount_amount,
        quantity: 1,
      });
    }

    const invoicePayload: Record<string, unknown> = {
      customer_id: zohoContactId,
      invoice_number: invoice.invoice_number,
      date: invoice.created_at?.split("T")[0] || new Date().toISOString().split("T")[0],
      due_date: invoice.due_date || undefined,
      line_items: lineItems,
      notes: invoice.notes || undefined,
      reference_number: invoice.invoice_number,
    };

    // Add tax if present
    if (invoice.tax_amount && invoice.tax_amount > 0) {
      invoicePayload.tax_total = invoice.tax_amount;
    }

    let zohoInvoiceId = invoice.zoho_invoice_id;

    if (zohoInvoiceId) {
      // Update existing
      const updateResp = await fetch(
        `${books_base_url}/api/v3/invoices/${zohoInvoiceId}?${orgParam}`,
        {
          method: "PUT",
          headers: zohoHeaders,
          body: JSON.stringify(invoicePayload),
        }
      );
      const updateData = await updateResp.json();

      if (!updateResp.ok || updateData.code !== 0) {
        console.error("Zoho invoice update failed:", updateData);
        await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", updateData.message || "Invoice update failed");
        return new Response(
          JSON.stringify({ error: "Failed to update invoice in Zoho", details: updateData.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else {
      // Create new
      const createResp = await fetch(
        `${books_base_url}/api/v3/invoices?${orgParam}`,
        {
          method: "POST",
          headers: zohoHeaders,
          body: JSON.stringify(invoicePayload),
        }
      );
      const createData = await createResp.json();

      if (!createResp.ok || createData.code !== 0) {
        console.error("Zoho invoice creation failed:", createData);
        await updateInvoiceSyncStatus(adminClient, invoiceId, "failed", createData.message || "Invoice creation failed");
        return new Response(
          JSON.stringify({ error: "Failed to create invoice in Zoho", details: createData.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      zohoInvoiceId = createData.invoice.invoice_id;
    }

    // Step 3: Record payment if invoice is paid
    if (invoice.payment_status === "paid" && invoice.amount_paid && invoice.amount_paid > 0) {
      try {
        const paymentPayload = {
          customer_id: zohoContactId,
          payment_mode: invoice.payment_method || "Cash",
          amount: invoice.amount_paid,
          date: invoice.paid_date || invoice.paid_at?.split("T")[0] || new Date().toISOString().split("T")[0],
          invoices: [
            {
              invoice_id: zohoInvoiceId,
              amount_applied: invoice.amount_paid,
            },
          ],
        };

        const payResp = await fetch(
          `${books_base_url}/api/v3/customerpayments?${orgParam}`,
          {
            method: "POST",
            headers: zohoHeaders,
            body: JSON.stringify(paymentPayload),
          }
        );
        const payData = await payResp.json();
        if (!payResp.ok) {
          console.warn("Zoho payment recording failed (non-fatal):", payData);
        }
      } catch (payErr) {
        console.warn("Payment recording error (non-fatal):", payErr);
      }
    }

    // Update invoice with sync status
    await updateInvoiceSyncStatus(adminClient, invoiceId, "synced", null, zohoInvoiceId);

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
  zohoInvoiceId?: string
) {
  const updates: Record<string, unknown> = {
    zoho_sync_status: status,
    zoho_sync_error: error || null,
    zoho_synced_at: status === "synced" ? new Date().toISOString() : undefined,
  };
  if (zohoInvoiceId) updates.zoho_invoice_id = zohoInvoiceId;

  await adminClient.from("invoices").update(updates).eq("id", invoiceId);
}
