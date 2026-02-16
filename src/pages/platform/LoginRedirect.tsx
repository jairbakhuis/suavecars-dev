import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import Auth from "@/pages/admin/Auth";
import { Loader2, AlertCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import suavecarLogo from "@/assets/suavecars-logo.png";
import { useMemo } from "react";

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

export default function LoginRedirect() {
  const navigate = useNavigate();
  const { user, isSuperAdmin, isAdmin, tenantMemberships, isLoading } = useAuth();
  const [resolving, setResolving] = useState(false);

  // Google OAuth "complete registration" state
  const [showCompanySetup, setShowCompanySetup] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [companySlug, setCompanySlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [setupSubmitting, setSetupSubmitting] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  const autoSlug = useMemo(() => generateSlug(companyName), [companyName]);
  const displaySlug = slugEdited ? companySlug : autoSlug;

  useEffect(() => {
    if (isLoading || !user) return;

    // If company setup form is already showing, don't redirect
    if (showCompanySetup) return;

    // Check if user came from "Sign up with Google" flow
    const signupIntent = localStorage.getItem("signup_intent");
    if (signupIntent) {
      localStorage.removeItem("signup_intent");
      setShowCompanySetup(true);
      return;
    }

    if (isSuperAdmin && tenantMemberships.length === 0) {
      navigate("/admin", { replace: true });
      return;
    }

    // Tenant member: resolve slug and redirect
    if (tenantMemberships.length > 0) {
      setResolving(true);
      const tenantId = tenantMemberships[0].tenant_id;
      supabase
        .from("tenants")
        .select("slug")
        .eq("id", tenantId)
        .single()
        .then(({ data }) => {
          if (data?.slug) {
            navigate(`/${data.slug}/admin`, { replace: true });
          } else if (isSuperAdmin) {
            navigate("/admin", { replace: true });
          }
          setResolving(false);
        });
      return;
    }

    // Super admin without tenant memberships
    if (isSuperAdmin) {
      navigate("/admin", { replace: true });
      return;
    }

    // Authenticated user with no role and no tenant — likely a Google OAuth first-time user
    // Show company setup form
    if (!isAdmin && !isSuperAdmin && tenantMemberships.length === 0) {
      setShowCompanySetup(true);
    }
  }, [user, isSuperAdmin, isAdmin, tenantMemberships, isLoading, navigate]);

  const handleSlugChange = (value: string) => {
    setSlugEdited(true);
    setCompanySlug(generateSlug(value));
  };

  const handleCompanySetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);

    if (!companyName.trim() || companyName.trim().length < 2) {
      setSetupError("Company name must be at least 2 characters");
      return;
    }

    const finalSlug = slugEdited ? companySlug : autoSlug;
    if (!finalSlug || finalSlug.length < 2) {
      setSetupError("Please enter a valid company name");
      return;
    }

    setSetupSubmitting(true);

    try {
      // For Google OAuth users, we create the tenant directly since user already exists
      const response = await supabase.functions.invoke("register-tenant", {
        body: {
          companyName: companyName.trim(),
          slug: finalSlug,
          firstName: user?.user_metadata?.first_name || user?.user_metadata?.full_name?.split(" ")[0] || "",
          lastName: user?.user_metadata?.last_name || user?.user_metadata?.full_name?.split(" ").slice(1).join(" ") || "",
          email: user?.email || "",
          password: "", // Not needed for existing OAuth users
          existingUserId: user?.id, // Signal that user already exists
        },
      });

      if (response.error || response.data?.error) {
        setSetupError(response.data?.error || response.error?.message || "Setup failed");
      } else {
        // Navigate directly to the new tenant using the slug
        const newSlug = response.data?.slug || finalSlug;
        window.location.href = `/${newSlug}/admin`;
      }
    } catch (err) {
      setSetupError("An unexpected error occurred. Please try again.");
    }

    setSetupSubmitting(false);
  };

  if (isLoading || resolving) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Auth />;

  // Google OAuth user needs to complete company setup
  if (showCompanySetup) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center space-y-4">
            <div className="flex justify-center">
              <img src={suavecarLogo} alt="SuaveCars" className="h-14 w-auto" />
            </div>
            <div className="space-y-2">
              <CardTitle className="text-2xl">Complete Your Registration</CardTitle>
              <CardDescription>
                Welcome! Set up your rental company to get started.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {setupError && (
              <Alert variant="destructive" className="mb-4">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{setupError}</AlertDescription>
              </Alert>
            )}
            <form onSubmit={handleCompanySetup} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="companyName">Company Name</Label>
                <Input
                  id="companyName"
                  type="text"
                  placeholder="My Rental Company"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  disabled={setupSubmitting}
                  required
                  maxLength={100}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="companySlug">Company URL</Label>
                <div className="flex items-center gap-1">
                  <span className="text-sm text-muted-foreground whitespace-nowrap">
                    {window.location.host}/
                  </span>
                  <Input
                    id="companySlug"
                    type="text"
                    placeholder="my-rental-company"
                    value={displaySlug}
                    onChange={(e) => handleSlugChange(e.target.value)}
                    disabled={setupSubmitting}
                    className="flex-1"
                    maxLength={50}
                  />
                </div>
              </div>

              <Button type="submit" disabled={setupSubmitting} className="w-full h-11">
                {setupSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Setting up...
                  </>
                ) : (
                  "Create Company"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // User is authenticated but hasn't been redirected yet
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
}
