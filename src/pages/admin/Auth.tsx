import { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, AlertCircle, Mail, ArrowLeft } from "lucide-react";
import suavecarLogo from "@/assets/suavecars-logo.png";
import { z } from "zod";

type AuthMode = "signin" | "signup" | "forgot";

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

export default function Auth() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isLoading: authLoading, signIn, resetPassword } = useAuth();

  const emailSchema = z.string().email(t("auth.invalidEmail"));
  const passwordSchema = z.string().min(8, t("auth.passwordMinChars"));

  const [mode, setMode] = useState<AuthMode>("signin");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  
  const [companyName, setCompanyName] = useState("");
  const [companySlug, setCompanySlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");

  const autoSlug = useMemo(() => generateSlug(companyName), [companyName]);
  const displaySlug = slugEdited ? companySlug : autoSlug;

  const from = (location.state as { from?: { pathname: string } })?.from?.pathname || "/";

  useEffect(() => {
    const message = (location.state as { message?: string } | null)?.message;
    if (message) {
      setSuccessMessage(message);
    }
  }, [location.state]);

  useEffect(() => {
    if (user && !authLoading) {
      navigate(from, { replace: true });
    }
  }, [user, authLoading, navigate, from]);

  const resetForm = () => {
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setCompanyName("");
    setCompanySlug("");
    setSlugEdited(false);
    setFirstName("");
    setLastName("");
    setError(null);
    setSuccessMessage(null);
  };

  const handleModeChange = (newMode: AuthMode) => {
    resetForm();
    setMode(newMode);
  };

  const handleSlugChange = (value: string) => {
    setSlugEdited(true);
    setCompanySlug(generateSlug(value));
  };

  const handleSignup = async () => {
    if (!companyName.trim() || companyName.trim().length < 2) {
      setError(t("auth.companyNameMin"));
      return;
    }
    if (!firstName.trim()) {
      setError(t("auth.firstNameRequired"));
      return;
    }
    if (!lastName.trim()) {
      setError(t("auth.lastNameRequired"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("auth.passwordsDoNotMatch"));
      return;
    }

    const finalSlug = slugEdited ? companySlug : autoSlug;
    if (!finalSlug || finalSlug.length < 2) {
      setError(t("auth.invalidCompanyUrl"));
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await supabase.functions.invoke("register-tenant", {
        body: {
          companyName: companyName.trim(),
          slug: finalSlug,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.toLowerCase().trim(),
          password,
        },
      });

      if (response.error) {
        setError(friendlyAuthError(response.error.message || t("auth.registrationFailed")));
      } else if (response.data?.error) {
        setError(friendlyAuthError(response.data.error));
      } else {
        setSuccessMessage(t("auth.accountCreated"));
        setMode("signin");
        setEmail("");
        setPassword("");
        setConfirmPassword("");
        setCompanyName("");
        setCompanySlug("");
        setSlugEdited(false);
        setFirstName("");
        setLastName("");
      }
    } catch (err) {
      setError(t("auth.unexpectedError"));
    }

    setIsSubmitting(false);
  };

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const emailResult = emailSchema.safeParse(email);
    if (!emailResult.success) {
      setError(emailResult.error.errors[0].message);
      return;
    }

    if (mode === "forgot") {
      setIsSubmitting(true);
      const { error } = await resetPassword(email);
      setIsSubmitting(false);

      if (error) {
        setError(friendlyAuthError(error.message));
      } else {
        setSuccessMessage(t("auth.checkEmailReset"));
      }
      return;
    }

    const passwordResult = passwordSchema.safeParse(password);
    if (!passwordResult.success) {
      setError(passwordResult.error.errors[0].message);
      return;
    }

    if (mode === "signup") {
      await handleSignup();
      return;
    }

    setIsSubmitting(true);
    const { error } = await signIn(email, password);
    setIsSubmitting(false);

    if (error) {
      setError(friendlyAuthError(error.message));
    }
  };

  const friendlyAuthError = (msg: string): string => {
    const lower = msg.toLowerCase();
    if (lower.includes("invalid login credentials") || lower.includes("invalid_credentials"))
      return t("auth.incorrectCredentials");
    if (lower.includes("email not confirmed"))
      return t("auth.emailNotConfirmed");
    if (lower.includes("user not found") || lower.includes("no user found"))
      return t("auth.noAccountFound");
    if (lower.includes("too many requests") || lower.includes("rate limit"))
      return t("auth.tooManyAttempts");
    if (lower.includes("user banned") || lower.includes("user is banned"))
      return t("auth.accountLocked");
    if (lower.includes("signup disabled") || lower.includes("signups not allowed"))
      return t("auth.registrationDisabled");
    return msg;
  };

  const isCustomDomain = () => {
    const hostname = window.location.hostname;
    return !hostname.includes("lovable.app") && !hostname.includes("lovableproject.com") && hostname !== "localhost";
  };

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    setError(null);

    if (mode === "signup") {
      localStorage.setItem("signup_intent", "true");
    }

    try {
      if (isCustomDomain()) {
        // Custom domains: bypass Lovable auth-bridge, use direct Supabase OAuth
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: window.location.origin,
            skipBrowserRedirect: true,
          },
        });

        if (error) {
          setError(error.message || t("auth.failedGoogleSignIn"));
          localStorage.removeItem("signup_intent");
          setIsSubmitting(false);
          return;
        }

        if (data?.url) {
          window.location.href = data.url;
        }
      } else {
        // Lovable domains: use managed auth-bridge
        const { error } = await lovable.auth.signInWithOAuth("google", {
          redirect_uri: window.location.origin,
        });

        if (error) {
          setError(error.message || t("auth.failedGoogleSignIn"));
          localStorage.removeItem("signup_intent");
          setIsSubmitting(false);
        }
      }
    } catch (err) {
      setError(t("auth.unexpectedError"));
      localStorage.removeItem("signup_intent");
      setIsSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const getTitle = () => {
    switch (mode) {
      case "signup": return t("auth.createAccount");
      case "forgot": return t("auth.resetPassword");
      default: return t("auth.adminLogin");
    }
  };

  const getDescription = () => {
    switch (mode) {
      case "signup": return t("auth.signUpDescription");
      case "forgot": return t("auth.forgotDescription");
      default: return t("auth.signInDescription");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <div className="flex justify-center">
            <img src={suavecarLogo} alt="SuaveCars" className="h-14 w-auto" />
          </div>
          <div className="space-y-2">
            <CardTitle className="text-2xl">{getTitle()}</CardTitle>
            <CardDescription>{getDescription()}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {successMessage && (
            <Alert className="border-accent/50 bg-accent/10 text-foreground">
              <Mail className="h-4 w-4" />
              <AlertDescription>{successMessage}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleEmailPasswordSubmit} className="space-y-4">
            {mode === "signup" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="companyName">{t("auth.companyName")}</Label>
                  <Input
                    id="companyName"
                    type="text"
                    placeholder={t("auth.companyNamePlaceholder")}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    disabled={isSubmitting}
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
                      disabled={isSubmitting}
                      className="flex-1"
                      maxLength={50}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t("auth.companyUrlHint")}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="firstName">{t("auth.firstName")}</Label>
                    <Input
                      id="firstName"
                      type="text"
                      placeholder="John"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      disabled={isSubmitting}
                      required
                      maxLength={50}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName">{t("auth.lastName")}</Label>
                    <Input
                      id="lastName"
                      type="text"
                      placeholder="Doe"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      disabled={isSubmitting}
                      required
                      maxLength={50}
                    />
                  </div>
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">{t("auth.email")}</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            {mode !== "forgot" && (
              <div className="space-y-2">
                <Label htmlFor="password">{t("auth.password")}</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                  required
                  minLength={8}
                />
              </div>
            )}

            {mode === "signup" && (
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">{t("auth.confirmPassword")}</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isSubmitting}
                  required
                  minLength={8}
                />
              </div>
            )}

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-11"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {mode === "forgot" ? t("auth.sendingReset") : mode === "signup" ? t("auth.creatingAccount") : t("auth.signingIn")}
                </>
              ) : (
                mode === "forgot" ? t("auth.sendResetLink") : mode === "signup" ? t("auth.createAccount") : t("auth.signIn")
              )}
            </Button>
          </form>

          {mode === "signin" && (
            <button
              type="button"
              onClick={() => handleModeChange("forgot")}
              className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              {t("auth.forgotPassword")}
            </button>
          )}

          {mode === "forgot" && (
            <button
              type="button"
              onClick={() => handleModeChange("signin")}
              className="w-full flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              {t("auth.backToSignIn")}
            </button>
          )}

          {mode !== "forgot" && (
            <>
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card px-2 text-muted-foreground">{t("auth.orContinueWith")}</span>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={handleGoogleSignIn}
                disabled={isSubmitting}
                className="w-full h-11"
              >
                <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {mode === "signup" ? t("auth.signUpWithGoogle") : t("auth.signInWithGoogle")}
              </Button>

              <div className="text-center">
                {mode === "signin" ? (
                  <p className="text-sm text-muted-foreground">
                    {t("auth.dontHaveAccount")}{" "}
                    <button
                      type="button"
                      onClick={() => handleModeChange("signup")}
                      className="text-primary hover:underline font-medium"
                    >
                      {t("auth.signUp")}
                    </button>
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t("auth.alreadyHaveAccount")}{" "}
                    <button
                      type="button"
                      onClick={() => handleModeChange("signin")}
                      className="text-primary hover:underline font-medium"
                    >
                      {t("auth.signIn")}
                    </button>
                  </p>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
