import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, isSuperAdmin, isAdmin, tenantMemberships, isLoading } = useAuth();
  const [resolving, setResolving] = useState(false);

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
    if (showCompanySetup) return;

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

    if (isSuperAdmin) {
      navigate("/admin", { replace: true });
      return;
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
      setSetupError(t("auth.companyNameMin"));
      return;
    }

    const finalSlug = slugEdited ? companySlug : autoSlug;
    if (!finalSlug || finalSlug.length < 2) {
      setSetupError(t("auth.validCompanyName"));
      return;
    }

    setSetupSubmitting(true);

    try {
      const response = await supabase.functions.invoke("register-tenant", {
        body: {
          companyName: companyName.trim(),
          slug: finalSlug,
          firstName: user?.user_metadata?.first_name || user?.user_metadata?.full_name?.split(" ")[0] || "",
          lastName: user?.user_metadata?.last_name || user?.user_metadata?.full_name?.split(" ").slice(1).join(" ") || "",
          email: user?.email || "",
          password: "",
          existingUserId: user?.id,
        },
      });

      if (response.error || response.data?.error) {
        setSetupError(response.data?.error || response.error?.message || t("auth.unexpectedError"));
      } else {
        const newSlug = response.data?.slug || finalSlug;
        window.location.href = `/${newSlug}/admin`;
      }
    } catch (err) {
      setSetupError(t("auth.unexpectedError"));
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

  if (showCompanySetup) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center space-y-4">
            <div className="flex justify-center">
              <img src={suavecarLogo} alt="SuaveCars" className="h-14 w-auto" />
            </div>
            <div className="space-y-2">
              <CardTitle className="text-2xl">{t("auth.completeRegistration")}</CardTitle>
              <CardDescription>{t("auth.welcomeSetup")}</CardDescription>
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
                <Label htmlFor="companyName">{t("auth.companyName")}</Label>
                <Input
                  id="companyName"
                  type="text"
                  placeholder={t("auth.companyNamePlaceholder")}
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  disabled={setupSubmitting}
                  required
                  maxLength={100}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="companySlug">{t("auth.companyUrl")}</Label>
                <div className="flex items-center gap-1">
                  <span className="text-sm text-muted-foreground whitespace-nowrap">
                    {window.location.host}/
                  </span>
                  <Input
                    id="companySlug"
                    type="text"
                    placeholder={t("auth.companyUrlPlaceholder")}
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
                    {t("auth.settingUp")}
                  </>
                ) : (
                  t("auth.createCompany")
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
}
