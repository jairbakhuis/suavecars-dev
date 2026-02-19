import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useBusinessSettings, useUpdateBusinessSetting } from "@/hooks/use-settings";
import { toast } from "sonner";
import { Wrench, AlertCircle } from "lucide-react";

export function MaintenanceSettingsTab() {
  const { t } = useTranslation();
  const { data: settings = [], isLoading } = useBusinessSettings();
  const updateSetting = useUpdateBusinessSetting();

  const [intervalKm, setIntervalKm] = useState("10000");
  const [reminderKm, setReminderKm] = useState("1000");

  useEffect(() => {
    const intervalSetting = settings.find((s) => s.key === "maintenance_interval_km");
    const reminderSetting = settings.find((s) => s.key === "maintenance_reminder_km");
    if (intervalSetting) setIntervalKm(intervalSetting.value);
    if (reminderSetting) setReminderKm(reminderSetting.value);
  }, [settings]);

  const handleIntervalBlur = async () => {
    const interval = parseInt(intervalKm);
    if (isNaN(interval) || interval <= 0) {
      toast.error(t("settings.maintenanceIntervalInvalid"));
      return;
    }
    try {
      await updateSetting.mutateAsync({ key: "maintenance_interval_km", value: intervalKm });
      toast.success(t("settings.saved"));
    } catch (error) {
      toast.error(t("settings.saveFailed"));
    }
  };

  const handleReminderBlur = async () => {
    const reminder = parseInt(reminderKm);
    if (isNaN(reminder) || reminder <= 0) {
      toast.error(t("settings.maintenanceReminderInvalid"));
      return;
    }
    const interval = parseInt(intervalKm);
    if (!isNaN(interval) && reminder >= interval) {
      toast.error(t("settings.reminderLessThanInterval"));
      return;
    }
    try {
      await updateSetting.mutateAsync({ key: "maintenance_reminder_km", value: reminderKm });
      toast.success(t("settings.saved"));
    } catch (error) {
      toast.error(t("settings.saveFailed"));
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-48 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wrench className="h-5 w-5" />
            {t("settings.preventiveMaintenance")}
          </CardTitle>
          <CardDescription>{t("settings.preventiveMaintenanceDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="interval">{t("settings.maintenanceIntervalKm")}</Label>
              <Input
                id="interval"
                type="number"
                value={intervalKm}
                onChange={(e) => setIntervalKm(e.target.value)}
                onBlur={handleIntervalBlur}
                min="1"
              />
              <p className="text-sm text-muted-foreground">{t("settings.maintenanceIntervalHint")}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="reminder">{t("settings.reminderThresholdKm")}</Label>
              <Input
                id="reminder"
                type="number"
                value={reminderKm}
                onChange={(e) => setReminderKm(e.target.value)}
                onBlur={handleReminderBlur}
                min="1"
              />
              <p className="text-sm text-muted-foreground">{t("settings.reminderThresholdHint")}</p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-amber-800 dark:text-amber-200">{t("settings.howItWorks")}</p>
              <p className="text-amber-700 dark:text-amber-300">
                {t("settings.maintenanceExplanation", {
                  interval: parseInt(intervalKm).toLocaleString(),
                  reminder: parseInt(reminderKm).toLocaleString(),
                  warning: (parseInt(intervalKm) - parseInt(reminderKm)).toLocaleString(),
                })}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t("settings.maintenanceTypes")}</CardTitle>
          <CardDescription>{t("settings.maintenanceTypesDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-lg border p-4">
              <h4 className="font-medium text-primary">{t("settings.preventiveService")}</h4>
              <p className="mt-1 text-sm text-muted-foreground">{t("settings.preventiveServiceDesc")}</p>
            </div>
            <div className="rounded-lg border p-4">
              <h4 className="font-medium text-amber-600">{t("settings.repair")}</h4>
              <p className="mt-1 text-sm text-muted-foreground">{t("settings.repairDesc")}</p>
            </div>
            <div className="rounded-lg border p-4">
              <h4 className="font-medium text-destructive">{t("settings.damageRepair")}</h4>
              <p className="mt-1 text-sm text-muted-foreground">{t("settings.damageRepairDesc")}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
