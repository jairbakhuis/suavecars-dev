import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Car, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { z } from "zod";

const passwordSchema = z.string().min(8, "Password must be at least 8 characters");

export default function SetPassword() {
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
    // The token should be in the URL hash or query params from Supabase invite link
    const verifyToken = async () => {
      setIsVerifying(true);
      
      // Try to get session - if user clicked invite link, Supabase should have set up session
      const { data: { session }, error } = await supabase.auth.getSession();
      
      if (error) {
        console.error("Session error:", error);
        setError("Invalid or expired invitation link. Please request a new invitation.");
        setIsVerifying(false);
        return;
      }

      if (session) {
        setIsValidToken(true);
        setIsVerifying(false);
        return;
      }

      // Check URL hash for token (Supabase often puts it there)
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");
      const type = hashParams.get("type");

      if (accessToken && type === "invite") {
        // Set the session from the tokens
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken || "",
        });

        if (sessionError) {
          console.error("Session set error:", sessionError);
          setError("Failed to verify invitation. Please try clicking the link again or request a new invitation.");
        } else {
          setIsValidToken(true);
        }
      } else {
        // Wait a moment for auth state to settle
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        const { data: { session: retrySession } } = await supabase.auth.getSession();
        if (retrySession) {
          setIsValidToken(true);
        } else {
          setError("Invalid or expired invitation link. Please request a new invitation.");
        }
      }
      
      setIsVerifying(false);
    };

    verifyToken();
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validate password
    const passwordResult = passwordSchema.safeParse(password);
    if (!passwordResult.success) {
      setError(passwordResult.error.errors[0].message);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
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
      // Redirect to admin after a short delay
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
          <p className="text-muted-foreground">Verifying your invitation...</p>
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
            <CardTitle className="text-2xl">Set Up Your Account</CardTitle>
            <CardDescription>
              {isValidToken 
                ? "Create a password to complete your account setup"
                : "There was an issue with your invitation link"}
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
              <AlertDescription>
                This invitation link is invalid or has expired. Please contact an administrator for a new invitation.
              </AlertDescription>
            </Alert>
          )}

          {success ? (
            <Alert className="border-accent bg-accent/10 text-foreground">
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>
                Account set up successfully! Redirecting to admin panel...
              </AlertDescription>
            </Alert>
          ) : isValidToken && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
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
                <p className="text-xs text-muted-foreground">
                  Must be at least 8 characters
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm Password</Label>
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
                    Setting up account...
                  </>
                ) : (
                  "Set Password & Continue"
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
              Go to Sign In
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
