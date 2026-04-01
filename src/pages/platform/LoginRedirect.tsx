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
import { TenantAgreementDialog } from "@/components/platform/TenantAgreementDialog";
import { useMyAgreement } from "@/hooks/use-tenant-agreement";
import { SetupWizard } from "@/components/onboarding/SetupWizard";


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
  const [resolvedTenantId, setResolvedTenantId] = useState<string | null>(null);
  const [resolvedTenantName, setResolvedTenantName] = useState<string>("");
  const [resolvedSlug, setResolvedSlug] = useState<string | null>(null);
  const [tenantOptions, setTenantOptions] = useState<{ id: string; slug: string; name: string }[]>([]);
  const [showTenantPicker, setShowTenantPicker] = useState(false);
  const [showAgreement, setShowAgreement] = useState(false);
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [setupWizardCompleted, setSetupWizardCompleted] = useState<boolean | null>(null);

  const [showCompanySetup, setShowCompanySetup] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [companySlug, setCompanySlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [setupSubmitting, setSetupSubmitting] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  const autoSlug = useMemo(() => generateSlug(companyName), [companyName]);
  const displaySlug = slugEdited ? companySlug : autoSlug;

  // Check agreement status once we have a tenantId
  const { data: myAgreement, isLoading: agreementLoading } = useMyAgreement(resolvedTenantId);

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

    if (tenantMemberships.length === 1) {
      setResolving(true);
      const tenantId = tenantMemberships[0].tenant_id;
      supabase
        .from("tenants")
        .select("slug, name, setup_wizard_completed")
        .eq("id", tenantId)
        .single()
        .then(({ data }) => {
          if (data?.slug) {
            setResolvedTenantId(tenantId);
            setResolvedSlug(data.slug);
            setResolvedTenantName(data.name || "");
            setSetupWizardCompleted((data as any).setup_wizard_completed ?? true);
          } else if (isSuperAdmin) {
            navigate("/admin", { replace: true });
          }
          setResolving(false);
        });
      return;
    }

    if (tenantMemberships.length > 1) {
      setResolving(true);
      const tenantIds = tenantMemberships.map((m) => m.tenant_id);
      supabase
        .from("tenants")
        .select("id, slug, name")
        .in("id", tenantIds)
        .then(({ data }) => {
          if (data && data.length > 0) {
            setTenantOptions(data.map((t) => ({ id: t.id, slug: t.slug, name: t.name })));
            setShowTenantPicker(true);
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

  // Once agreement status is known, either show dialog, wizard, or navigate
  useEffect(() => {
    if (!resolvedTenantId || !resolvedSlug || agreementLoading) return;
    if (myAgreement === undefined) return; // still loading

    if (myAgreement === null) {
      // No agreement signed yet — show the dialog
      setShowAgreement(true);
    } else if (setupWizardCompleted === false) {
      // Agreement signed but wizard not done — show wizard
      setShowSetupWizard(true);
    } else {
      // All done — proceed to dashboard
      navigate(`/${resolvedSlug}/admin`, { replace: true });
    }
  }, [resolvedTenantId, resolvedSlug, myAgreement, agreementLoading, setupWizardCompleted, navigate]);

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

  if (isLoading || resolving || (resolvedTenantId && agreementLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Auth />;

  // Blocking agreement dialog for tenants that haven't signed yet
  if (showAgreement && resolvedTenantId && resolvedSlug) {
    return (
      <TenantAgreementDialog
        tenantId={resolvedTenantId}
        businessName={resolvedTenantName}
        onSigned={() => {
          setShowAgreement(false);
          if (setupWizardCompleted === false) {
            setShowSetupWizard(true);
          } else {
            navigate(`/${resolvedSlug}/admin`, { replace: true });
          }
        }}
      />
    );
  }

  // Setup wizard for new tenants (after agreement)
  if (showSetupWizard && resolvedTenantId && resolvedSlug) {
    return (
      <SetupWizard
        tenantId={resolvedTenantId}
        tenantName={resolvedTenantName}
        onComplete={() => navigate(`/${resolvedSlug}/admin`, { replace: true })}
      />
    );
  }

  if (showTenantPicker) {
    const handlePickTenant = (tenant: { id: string; slug: string; name: string }) => {
      setShowTenantPicker(false);
      setResolvedTenantId(tenant.id);
      setResolvedSlug(tenant.slug);
      setResolvedTenantName(tenant.name);
    };

    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center space-y-4">
            <div className="flex justify-center">
              <img src={suavecarLogo} alt="SuaveCars" className="h-14 w-auto" />
            </div>
            <div className="space-y-2">
              <CardTitle className="text-2xl">Select Workspace</CardTitle>
              <CardDescription>You have access to multiple workspaces. Choose one to continue.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {tenantOptions.map((tenant) => (
              <Button
                key={tenant.id}
                variant="outline"
                className="w-full justify-start h-14 text-left"
                onClick={() => handlePickTenant(tenant)}
              >
                <div className="flex flex-col items-start">
                  <span className="font-medium">{tenant.name}</span>
                  <span className="text-xs text-muted-foreground">/{tenant.slug}</span>
                </div>
              </Button>
            ))}
            {isSuperAdmin && (
              <Button
                variant="ghost"
                className="w-full mt-4 text-muted-foreground"
                onClick={() => navigate("/admin", { replace: true })}
              >
                Go to Platform Admin
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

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
