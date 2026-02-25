import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Car, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";

export default function SetPassword() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isVerifying, setIsVerifying] = useState(true);
  const [isValidToken, setIsValidToken] = useState(false);

  useEffect(() => {
    const verifyToken = async () => {
      setIsVerifying(true);
      
      // 1. Check for PKCE code in query params (modern Supabase flow)
      const urlParams = new URLSearchParams(window.location.search);
      const code = urlParams.get("code");
      
      if (code) {
        console.log("Found PKCE code, exchanging for session...");
        const { error: codeError } = await supabase.auth.exchangeCodeForSession(code);
        if (codeError) {
          console.error("PKCE exchange error:", codeError);
          setError(t("auth.invalidInvitationLink"));
        } else {
          setIsValidToken(true);
          // Clean up URL
          window.history.replaceState({}, "", window.location.pathname);
        }
        setIsVerifying(false);
        return;
      }

      // 2. Check for existing session
      const { data: { session }, error } = await supabase.auth.getSession();
      
      if (error) {
        console.error("Session error:", error);
        setError(t("auth.invalidInvitationLink"));
        setIsVerifying(false);
        return;
      }

      if (session) {
        setIsValidToken(true);
        setIsVerifying(false);
        return;
      }

      // 3. Check for hash fragment tokens (legacy flow)
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");
      const type = hashParams.get("type");

      if (accessToken && (type === "invite" || type === "recovery" || type === "signup")) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken || "",
        });

        if (sessionError) {
          console.error("Session set error:", sessionError);
          setError(t("auth.failedToVerify"));
        } else {
          setIsValidToken(true);
        }
      } else {
        // 4. Wait briefly for Supabase auth listener to process
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        const { data: { session: retrySession } } = await supabase.auth.getSession();
        if (retrySession) {
          setIsValidToken(true);
        } else {
          setError(t("auth.invalidInvitationLink"));
        }
      }
      
      setIsVerifying(false);
    };

    verifyToken();
  }, [searchParams, t]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError(t("auth.passwordMinChars"));
      return;
    }

    if (password !== confirmPassword) {
      setError(t("auth.passwordsDoNotMatch"));
      return;
    }

    setIsSubmitting(true);
    
    const { error: updateError } = await supabase.auth.updateUser({
      password: password,
    });

    setIsSubmitting(false);

    if (updateError) {
      setError(updateError.message);
    } else {
      setSuccess(true);
      setTimeout(() => {
        navigate("/admin", { replace: true });
      }, 2000);
    }
  };

  if (isVerifying) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
          <p className="text-muted-foreground">{t("auth.verifyingInvitation")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <div className="flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary">
              <Car className="h-7 w-7 text-primary-foreground" />
            </div>
          </div>
          <div className="space-y-2">
            <CardTitle className="text-2xl">{t("auth.setUpAccount")}</CardTitle>
            <CardDescription>
              {isValidToken 
                ? t("auth.createPasswordDesc")
                : t("auth.invitationIssue")}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {!isValidToken && !error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{t("auth.invitationExpired")}</AlertDescription>
            </Alert>
          )}

          {success ? (
            <Alert className="border-accent bg-accent/10 text-foreground">
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>{t("auth.accountSetUp")}</AlertDescription>
            </Alert>
          ) : isValidToken && (
            <form onSubmit={handleSubmit} className="space-y-4">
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
                <p className="text-xs text-muted-foreground">{t("auth.mustBeAtLeast8Chars")}</p>
              </div>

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

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-11"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {t("auth.settingUpAccount")}
                  </>
                ) : (
                  t("auth.setPasswordContinue")
                )}
              </Button>
            </form>
          )}

          {!isValidToken && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => navigate("/admin/auth")}
            >
              {t("auth.goToSignIn")}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
