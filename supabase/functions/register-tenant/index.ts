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
      // Check if email already exists
      const { data: existingUsers } = await supabase.auth.admin.listUsers();
      const emailExists = existingUsers?.users?.some(
        (u) => u.email?.toLowerCase() === email.toLowerCase()
      );
      if (emailExists) {
        return new Response(
          JSON.stringify({ error: "An account with this email already exists. Please sign in instead." }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Create auth user (email NOT auto-confirmed)
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email: email.toLowerCase().trim(),
        password,
        email_confirm: false,
        user_metadata: {
          first_name: firstName?.trim() || "",
          last_name: lastName?.trim() || "",
        },
      });

      if (authError || !authData.user) {
        console.error("Auth user creation failed:", authError);
        return new Response(
          JSON.stringify({ error: authError?.message || "Failed to create user account" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      userId = authData.user.id;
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

    // 6. Send confirmation email only for new (non-OAuth) users
    if (!existingUserId && email && password) {
      const { error: inviteError } = await supabase.auth.admin.generateLink({
        type: "signup",
        email: email.toLowerCase().trim(),
        password,
      });

      if (inviteError) {
        console.error("Failed to generate confirmation link:", inviteError);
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
