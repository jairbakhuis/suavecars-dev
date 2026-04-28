import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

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
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !userData.user) {
      console.error("Auth error:", userError?.message);
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const user = userData.user;
    const userId = user.id;
    const body = await req.json();
    const { tenantId, action, accountId } = body;

    if (!tenantId) {
      return new Response(JSON.stringify({ error: "tenantId required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify user has access to tenant using service role (bypasses RLS)
    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Check tenant_users (new RBAC system)
    const { data: tenantUser, error: tuError } = await adminClient
      .from("tenant_users")
      .select("id")
      .eq("user_id", userId)
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .maybeSingle();

    console.log("tenant_users check:", { userId, tenantId, found: !!tenantUser, error: tuError?.message });

    // Also check legacy tenant_memberships as fallback
    const { data: legacyMembership } = await adminClient
      .from("tenant_memberships")
      .select("role")
      .eq("user_id", userId)
      .eq("tenant_id", tenantId)
      .maybeSingle();

    console.log("legacy membership check:", { found: !!legacyMembership, role: legacyMembership?.role });

    // Check if user is super_admin
    const { data: superAdmin } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "super_admin")
      .maybeSingle();

    console.log("super_admin check:", { found: !!superAdmin });

    const hasAccess = !!tenantUser || !!legacyMembership || !!superAdmin;

    if (!hasAccess) {
      console.error("Permission denied for user:", userId, "tenant:", tenantId);
      return new Response(JSON.stringify({ error: "Insufficient permissions" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) {
      return new Response(JSON.stringify({ error: "STRIPE_SECRET_KEY not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (stripeKey.startsWith("pk_")) {
      return new Response(JSON.stringify({ error: "Invalid key: using publishable key instead of secret key" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const stripe = new Stripe(stripeKey, {
      apiVersion: "2025-08-27.basil",
    });

    // Action: create - Create a Stripe Connect account and return onboarding link
    if (action === "create") {
      // Check if tenant already has a Stripe account
      const { data: tenant } = await adminClient
        .from("tenants")
        .select("stripe_account_id, stripe_onboarding_complete, name")
        .eq("id", tenantId)
        .single();

      let stripeAccountId = tenant?.stripe_account_id;

      if (!stripeAccountId) {
        // Create new Standard Connect account
        const account = await stripe.accounts.create({
          type: "standard",
          metadata: { tenant_id: tenantId },
        });
        stripeAccountId = account.id;

        // Save account ID to tenant
        await adminClient
          .from("tenants")
          .update({ stripe_account_id: stripeAccountId })
          .eq("id", tenantId);
      }

      // Create account link for onboarding
      const origin = req.headers.get("origin") || "https://suavecarssaas.lovable.app";
      const accountLink = await stripe.accountLinks.create({
        account: stripeAccountId,
        refresh_url: `${origin}/settings?tab=payments&stripe=refresh`,
        return_url: `${origin}/settings?tab=payments&stripe=complete&account=${stripeAccountId}`,
        type: "account_onboarding",
      });

      return new Response(JSON.stringify({ url: accountLink.url, accountId: stripeAccountId }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Action: verify - Check if onboarding is complete
    if (action === "verify") {
      if (!accountId) {
        return new Response(JSON.stringify({ error: "accountId required" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const account = await stripe.accounts.retrieve(accountId);
      const isComplete = account.charges_enabled && account.payouts_enabled;

      if (isComplete) {
        await adminClient
          .from("tenants")
          .update({ stripe_onboarding_complete: true })
          .eq("id", tenantId);
      }

      return new Response(
        JSON.stringify({
          charges_enabled: account.charges_enabled,
          payouts_enabled: account.payouts_enabled,
          onboarding_complete: isComplete,
          business_profile: account.business_profile,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: disconnect - Remove Stripe account from tenant
    if (action === "disconnect") {
      await adminClient
        .from("tenants")
        .update({ stripe_account_id: null, stripe_onboarding_complete: false })
        .eq("id", tenantId);

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Action: status - Get current Stripe account status
    if (action === "status") {
      const { data: tenant } = await adminClient
        .from("tenants")
        .select("stripe_account_id, stripe_onboarding_complete")
        .eq("id", tenantId)
        .single();

      if (!tenant?.stripe_account_id) {
        return new Response(JSON.stringify({ connected: false }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      try {
        const account = await stripe.accounts.retrieve(tenant.stripe_account_id);
        return new Response(
          JSON.stringify({
            connected: true,
            accountId: tenant.stripe_account_id,
            onboarding_complete: tenant.stripe_onboarding_complete,
            charges_enabled: account.charges_enabled,
            payouts_enabled: account.payouts_enabled,
            business_profile: account.business_profile,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      } catch {
        return new Response(JSON.stringify({ connected: false }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Stripe Connect onboard error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
