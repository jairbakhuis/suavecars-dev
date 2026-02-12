import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useBusinessSettings, useUpdateBusinessSetting } from "@/hooks/use-settings";
import { toast } from "sonner";
import { Loader2, Save, Mail, Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface EmailSettingsCardProps {
  settings: Array<{ key: string; value: string }> | undefined;
}

export function EmailSettingsCard({ settings }: EmailSettingsCardProps) {
  const { t } = useTranslation();
  const updateSetting = useUpdateBusinessSetting();
  const [senderName, setSenderName] = useState("");
  const [replyToEmail, setReplyToEmail] = useState("");

  useEffect(() => {
    const senderNameSetting = settings?.find((s) => s.key === "email_sender_name");
    if (senderNameSetting) {
      setSenderName(senderNameSetting.value);
    }

    const replyToSetting = settings?.find((s) => s.key === "email_reply_to");
    if (replyToSetting) {
      setReplyToEmail(replyToSetting.value);
    }
  }, [settings]);

  const handleSaveSenderName = async () => {
    if (!senderName.trim()) {
      toast.error(t("settings.emailSenderNameRequired"));
      return;
    }

    try {
      await updateSetting.mutateAsync({ key: "email_sender_name", value: senderName.trim() });
      toast.success(t("settings.saved"));
    } catch (error) {
      toast.error(t("settings.saveFailed"));
    }
  };

  const handleSaveReplyTo = async () => {
    if (!replyToEmail.trim()) {
      toast.error(t("settings.emailReplyToRequired"));
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(replyToEmail.trim())) {
      toast.error(t("validation.invalidEmail"));
      return;
    }

    try {
      await updateSetting.mutateAsync({ key: "email_reply_to", value: replyToEmail.trim() });
      toast.success(t("settings.saved"));
    } catch (error) {
      toast.error(t("settings.saveFailed"));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="h-5 w-5" />
          {t("settings.emailSettings")}
        </CardTitle>
        <CardDescription>
          {t("settings.emailSettingsDescription")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <Alert>
          <Info className="h-4 w-4" />
          <AlertDescription>
            {t("settings.emailReplyToHint")}
          </AlertDescription>
        </Alert>

        <div className="grid gap-4 max-w-md">
          <div className="space-y-2">
            <Label htmlFor="sender-name">{t("settings.emailSenderName")}</Label>
            <p className="text-sm text-muted-foreground">
              {t("settings.emailSenderNameHint")}
            </p>
            <div className="flex gap-2">
              <Input
                id="sender-name"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="My Rental Company"
              />
              <Button onClick={handleSaveSenderName} disabled={updateSetting.isPending}>
                {updateSetting.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="reply-to-email">{t("settings.emailReplyTo")}</Label>
            <p className="text-sm text-muted-foreground">
              {t("settings.emailReplyToDescription")}
            </p>
            <div className="flex gap-2">
              <Input
                id="reply-to-email"
                type="email"
                value={replyToEmail}
                onChange={(e) => setReplyToEmail(e.target.value)}
                placeholder="reservations@yourcompany.com"
              />
              <Button onClick={handleSaveReplyTo} disabled={updateSetting.isPending}>
                {updateSetting.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </div>

        {(senderName || replyToEmail) && (
          <div className="p-4 bg-muted/50 rounded-lg max-w-md">
            <p className="text-sm font-medium mb-2">{t("settings.emailPreview")}:</p>
            <div className="text-sm space-y-1 text-muted-foreground">
              <div><strong>From:</strong> {senderName || "Car Rental"} &lt;noreply@suavecars.com&gt;</div>
              {replyToEmail && <div><strong>Reply-To:</strong> {replyToEmail}</div>}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
