import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const RESERVED_SLUGS = [
  "admin",
  "api",
  "platform",
  "app",
  "www",
  "auth",
  "login",
  "signup",
  "register",
  "dashboard",
  "settings",
  "public",
  "static",
  "assets",
  "help",
  "support",
  "billing",
  "docs",
];

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .substring(0, 50);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { companyName, slug, firstName, lastName, email, password, existingUserId } =
      await req.json();

    // Input validation
    if (!companyName || typeof companyName !== "string" || companyName.trim().length < 2) {
      return new Response(
        JSON.stringify({ error: "Company name must be at least 2 characters" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!existingUserId && (!email || typeof email !== "string" || !email.includes("@"))) {
      return new Response(
        JSON.stringify({ error: "A valid email address is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!existingUserId && (!password || typeof password !== "string" || password.length < 8)) {
      return new Response(
        JSON.stringify({ error: "Password must be at least 8 characters" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!existingUserId) {
      if (!firstName || typeof firstName !== "string" || firstName.trim().length < 1) {
        return new Response(
          JSON.stringify({ error: "First name is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (!lastName || typeof lastName !== "string" || lastName.trim().length < 1) {
        return new Response(
          JSON.stringify({ error: "Last name is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Validate and sanitize slug
    const finalSlug = slug ? generateSlug(slug) : generateSlug(companyName);
    if (!finalSlug || finalSlug.length < 2) {
      return new Response(
        JSON.stringify({ error: "Could not generate a valid URL slug from the company name" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (RESERVED_SLUGS.includes(finalSlug)) {
      return new Response(
        JSON.stringify({ error: `The URL "${finalSlug}" is reserved. Please choose a different company name or edit the URL.` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Check slug uniqueness
    const { data: existingTenant } = await supabase
      .from("tenants")
      .select("id")
      .eq("slug", finalSlug)
      .maybeSingle();

    if (existingTenant) {
      return new Response(
        JSON.stringify({ error: `The URL "${finalSlug}" is already taken. Please choose a different one.` }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let userId: string;

    if (existingUserId) {
      // OAuth user already exists — just use their ID
      userId = existingUserId;
    } else {
      // Try to create auth user first
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email: email.toLowerCase().trim(),
        password,
        email_confirm: false,
        user_metadata: {
          first_name: firstName?.trim() || "",
          last_name: lastName?.trim() || "",
        },
      });

      if (authError) {
        console.error("Auth user creation failed:", authError);
        const errorCode = (authError as any)?.code || "";
        const errorMsg = authError?.message?.toLowerCase() || "";

        // If user already exists, check if they have any tenant memberships
        if (errorCode === "email_exists" || errorMsg.includes("already") || errorMsg.includes("exists")) {
          // Look up the existing user and check if they have tenants
          const { data: listData } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1 });
          // Search by email from all users
          const { data: allUsers } = await supabase.auth.admin.listUsers({ perPage: 1000 });
          const existingUser = allUsers?.users?.find(
            (u) => u.email?.toLowerCase() === email.toLowerCase().trim()
          );

          if (existingUser) {
            // Check if user has any tenant memberships
            const { data: memberships } = await supabase
              .from("tenant_memberships")
              .select("id")
              .eq("user_id", existingUser.id)
              .limit(1);

            if (!memberships || memberships.length === 0) {
              // User exists but has no tenants — delete and recreate
              await supabase.auth.admin.deleteUser(existingUser.id);
              // Clean up any leftover data
              await supabase.from("profiles").delete().eq("user_id", existingUser.id);
              await supabase.from("user_roles").delete().eq("user_id", existingUser.id);
              await supabase.from("authorized_admin_emails").delete().eq("email", email.toLowerCase().trim());

              // Recreate
              const { data: newAuthData, error: newAuthError } = await supabase.auth.admin.createUser({
                email: email.toLowerCase().trim(),
                password,
                email_confirm: false,
                user_metadata: {
                  first_name: firstName?.trim() || "",
                  last_name: lastName?.trim() || "",
                },
              });

              if (newAuthError || !newAuthData.user) {
                console.error("Retry auth user creation failed:", newAuthError);
                return new Response(
                  JSON.stringify({ error: newAuthError?.message || "Failed to create user account" }),
                  { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
                );
              }
              userId = newAuthData.user.id;
            } else {
              return new Response(
                JSON.stringify({ error: "An account with this email already exists. Please sign in instead." }),
                { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
              );
            }
          } else {
            return new Response(
              JSON.stringify({ error: "An account with this email already exists. Please sign in instead." }),
              { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        } else {
          return new Response(
            JSON.stringify({ error: authError?.message || "Failed to create user account" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      } else {
        userId = authData.user!.id;
      }
    }

    // 2. Create tenant record
    const { data: tenant, error: tenantError } = await supabase
      .from("tenants")
      .insert({
        name: companyName.trim(),
        slug: finalSlug,
        owner_user_id: userId,
      })
      .select("id")
      .single();

    if (tenantError || !tenant) {
      console.error("Tenant creation failed:", tenantError);
      // Cleanup: delete the auth user only if we created it
      if (!existingUserId) {
        await supabase.auth.admin.deleteUser(userId);
      }
      return new Response(
        JSON.stringify({ error: "Failed to create company. Please try again." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const tenantId = tenant.id;

    // 3. Create authorized_admin_emails entry
    const userEmail = email ? email.toLowerCase().trim() : "";
    if (userEmail) {
      const { error: authEmailError } = await supabase
        .from("authorized_admin_emails")
        .insert({
          email: userEmail,
          role: "admin",
          tenant_id: tenantId,
        });

      if (authEmailError) {
        console.error("Authorized email insertion failed:", authEmailError);
      }
    }

    // 4. Create user_roles entry
    const { error: roleError } = await supabase
      .from("user_roles")
      .insert({
        user_id: userId,
        role: "admin",
      });

    if (roleError) {
      console.error("User role insertion failed:", roleError);
    }

    // 5. Create tenant_membership (owner)
    // Note: the create_owner_membership trigger on tenants table should already do this,
    // but we ensure it exists
    const { error: membershipError } = await supabase
      .from("tenant_memberships")
      .upsert(
        {
          user_id: userId,
          tenant_id: tenantId,
          role: "owner",
        },
        { onConflict: "tenant_id,user_id" }
      );

    if (membershipError) {
      console.error("Tenant membership insertion failed:", membershipError);
    }

    // 5b. Create the placeholder/dummy vehicle for this tenant.
    // It is hidden from the public website, analytics, and platform billing,
    // and is always available for staff to assign when no real vehicle is free.
    try {
      const placeholderPlate = `PLACEHOLDER-${tenantId.substring(0, 8)}`;
      const { data: placeholderModel, error: phModelError } = await supabase
        .from("car_models")
        .insert({
          tenant_id: tenantId,
          brand: "Internal",
          model: "Placeholder",
          year: null,
          daily_rate: 0,
          seats: 5,
          transmission: "automatic",
          fuel_type: "petrol",
          is_placeholder: true,
        } as any)
        .select("id")
        .single();

      if (phModelError || !placeholderModel) {
        console.error("Placeholder model creation failed:", phModelError);
      } else {
        const { error: phVehicleError } = await supabase
          .from("vehicles")
          .insert({
            tenant_id: tenantId,
            car_model_id: placeholderModel.id,
            license_plate: placeholderPlate,
            status: "available",
            is_placeholder: true,
          } as any);
        if (phVehicleError) {
          console.error("Placeholder vehicle creation failed:", phVehicleError);
        }
      }
    } catch (phErr) {
      console.error("Failed to provision placeholder vehicle:", phErr);
    }

    // 6. Send confirmation email only for new (non-OAuth) users
    if (!existingUserId && email && password) {
      const resendApiKey = Deno.env.get("RESEND_API_KEY");

      // Generate confirmation link
      const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
        type: "signup",
        email: email.toLowerCase().trim(),
        password,
      });

      if (linkError) {
        console.error("Failed to generate confirmation link:", linkError);
      } else if (resendApiKey && linkData?.properties?.action_link) {
        const confirmLink = linkData.properties.action_link;
        const PLATFORM_URL = "https://saas.suavecars.com";

        // Send confirmation email via Resend
        try {
          const emailResponse = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: `SuaveCars <noreply@suavecars.com>`,
              to: [email.toLowerCase().trim()],
              subject: `Verify your ${companyName.trim()} account`,
              html: `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f4f4f5; padding: 40px; margin: 0;">
  <div style="max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; padding: 40px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <h1 style="color: #18181b; margin-top: 0;">Welcome to SuaveCars!</h1>
    <p style="color: #3f3f46; line-height: 1.6;">
      Your rental business <strong>${companyName.trim()}</strong> has been created. Please verify your email to get started.
    </p>
    <div style="margin: 24px 0;">
      <a href="${confirmLink}" style="display: inline-block; background: #18181b; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 500;">Verify Email & Get Started</a>
    </div>
    <p style="color: #a1a1aa; font-size: 13px; margin-top: 32px;">
      This link expires in 24 hours. If you didn't create this account, you can safely ignore this email.
    </p>
  </div>
</body>
</html>`,
            }),
          });

          if (!emailResponse.ok) {
            const errorText = await emailResponse.text();
            console.error("Resend email send failed:", errorText);
          } else {
            console.log("Confirmation email sent to:", email);
          }
        } catch (emailErr) {
          console.error("Failed to send confirmation email:", emailErr);
        }
      } else {
        console.error("Cannot send confirmation email: missing RESEND_API_KEY or action_link");
      }
    }

    // 6b. Send Getting Started / tips email to the new tenant
    const resendApiKeyTips = Deno.env.get("RESEND_API_KEY");
    const recipientEmail = email ? email.toLowerCase().trim() : "";
    if (resendApiKeyTips && recipientEmail) {
      try {
        const PLATFORM_URL = "https://saas.suavecars.com";
        const firstNameSafe = firstName?.trim() || "there";
        const tipsResponse = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${resendApiKeyTips}`,
          },
          body: JSON.stringify({
            from: "SuaveCars <info@suavecars.com>",
            to: [recipientEmail],
            reply_to: "info@suavecars.com",
            subject: `Getting started with SuaveCars — your first 5 steps`,
            html: `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f4f4f5; padding: 40px; margin: 0; color: #18181b;">
  <div style="max-width: 620px; margin: 0 auto; background: white; border-radius: 12px; padding: 40px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <h1 style="margin-top: 0; font-size: 24px;">Welcome aboard, ${firstNameSafe} 👋</h1>
    <p style="color: #3f3f46; line-height: 1.6;">
      Thanks for signing up <strong>${companyName.trim()}</strong> on SuaveCars. Here's the quickest path to get your fleet live and accepting bookings.
    </p>

    <h2 style="font-size: 16px; margin-top: 28px; color: #18181b;">✅ Your first 5 steps</h2>

    <ol style="color: #3f3f46; line-height: 1.7; padding-left: 20px;">
      <li><strong>Business profile</strong> — Add your company name, address, currency and tax rate (VAT/BTW). This powers every invoice and your booking website. <em>Settings → Business</em></li>
      <li><strong>Add a location</strong> — At least one pickup location is required before you can add vehicles. <em>Settings → Locations</em></li>
      <li><strong>Create categories &amp; models</strong> — Define your pricing tiers (Economy, SUV, Premium…) with daily rates. Models inherit these rates. <em>Fleet → Categories / Models</em></li>
      <li><strong>Add your first vehicle</strong> — License plate, model, current odometer and fuel level. That's all you need to start booking it. <em>Fleet → Vehicles → Add</em></li>
      <li><strong>Test a reservation</strong> — Create a manual reservation to see the full flow: pickup inspection → contract → return → invoice.</li>
    </ol>

    <h2 style="font-size: 16px; margin-top: 28px; color: #18181b;">🚀 Once you're live</h2>
    <ul style="color: #3f3f46; line-height: 1.7; padding-left: 20px;">
      <li><strong>Connect Stripe</strong> to accept online payments and downpayments. <em>Settings → Payments</em></li>
      <li><strong>Customize your contract template</strong> with your terms and branding. <em>Settings → Contracts</em></li>
      <li><strong>Publish your booking website</strong> or embed the booking widget on your existing site. <em>Settings → Website</em></li>
      <li><strong>Invite your team</strong> with Admin or Staff roles. <em>Settings → Team</em></li>
    </ul>

    <div style="margin: 32px 0;">
      <a href="${PLATFORM_URL}" style="display: inline-block; background: #18181b; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 500;">Open my dashboard</a>
    </div>

    <p style="color: #3f3f46; line-height: 1.6; margin-top: 24px;">
      Stuck on something? Just reply to this email — we read every message.
    </p>

    <p style="color: #71717a; font-size: 13px; margin-top: 32px;">
      — The SuaveCars team
    </p>
  </div>
</body></html>`,
          }),
        });
        if (!tipsResponse.ok) {
          console.error("Tips email send failed:", await tipsResponse.text());
        } else {
          console.log("Getting started email sent to:", recipientEmail);
        }
      } catch (tipsErr) {
        console.error("Failed to send getting started email:", tipsErr);
      }
    }

    // 7. Notify platform owner about new signup
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (resendKey) {
      try {
        const userEmail = email ? email.toLowerCase().trim() : existingUserId || "OAuth user";
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${resendKey}`,
          },
          body: JSON.stringify({
            from: "SuaveCars <noreply@suavecars.com>",
            to: ["jair.bakhuis@gmail.com"],
            subject: `🎉 New signup: ${companyName.trim()}`,
            html: `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f4f4f5; padding: 40px; margin: 0;">
  <div style="max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; padding: 40px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    <h1 style="color: #18181b; margin-top: 0;">New Tenant Signup</h1>
    <p style="color: #3f3f46; line-height: 1.6;">A new tenant just registered on SuaveCars SaaS.</p>
    <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
      <tr><td style="padding: 8px 0; color: #71717a; width: 140px;">Company</td><td style="padding: 8px 0; font-weight: 600; color: #18181b;">${companyName.trim()}</td></tr>
      <tr><td style="padding: 8px 0; color: #71717a;">Slug</td><td style="padding: 8px 0; font-weight: 600; color: #18181b;">/${finalSlug}</td></tr>
      <tr><td style="padding: 8px 0; color: #71717a;">Email</td><td style="padding: 8px 0; font-weight: 600; color: #18181b;">${userEmail}</td></tr>
      <tr><td style="padding: 8px 0; color: #71717a;">Name</td><td style="padding: 8px 0; font-weight: 600; color: #18181b;">${firstName?.trim() || "—"} ${lastName?.trim() || ""}</td></tr>
      <tr><td style="padding: 8px 0; color: #71717a;">Registered at</td><td style="padding: 8px 0; font-weight: 600; color: #18181b;">${new Date().toISOString()}</td></tr>
    </table>
    <a href="https://saas.suavecars.com/admin/tenants" style="display: inline-block; background: #18181b; color: white; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-weight: 500;">View in Platform</a>
  </div>
</body></html>`,
          }),
        });
        console.log("Signup notification sent to platform owner");
      } catch (notifyErr) {
        console.error("Failed to send signup notification:", notifyErr);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        slug: finalSlug,
        message: "Account created. Please check your email to verify your account.",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Unexpected error:", err);
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
