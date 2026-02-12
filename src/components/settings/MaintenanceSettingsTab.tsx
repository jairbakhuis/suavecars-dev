import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useBusinessSettings, useUpdateBusinessSetting } from "@/hooks/use-settings";
import { toast } from "sonner";
import { Wrench, AlertCircle, Save } from "lucide-react";

export function MaintenanceSettingsTab() {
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

  const handleSave = async () => {
    const interval = parseInt(intervalKm);
    const reminder = parseInt(reminderKm);

    if (isNaN(interval) || interval <= 0) {
      toast.error("Please enter a valid maintenance interval");
      return;
    }

    if (isNaN(reminder) || reminder <= 0) {
      toast.error("Please enter a valid reminder threshold");
      return;
    }

    if (reminder >= interval) {
      toast.error("Reminder threshold must be less than the maintenance interval");
      return;
    }

    try {
      await updateSetting.mutateAsync({
        key: "maintenance_interval_km",
        value: intervalKm,
      });

      await updateSetting.mutateAsync({
        key: "maintenance_reminder_km",
        value: reminderKm,
      });

      toast.success("Maintenance settings saved successfully");
    } catch (error) {
      toast.error("Failed to save maintenance settings");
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
            Preventive Maintenance Settings
          </CardTitle>
          <CardDescription>
            Configure automatic maintenance reminders based on kilometers driven
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="interval">Maintenance Interval (KM)</Label>
              <Input
                id="interval"
                type="number"
                value={intervalKm}
                onChange={(e) => setIntervalKm(e.target.value)}
                placeholder="e.g., 10000"
                min="1"
              />
              <p className="text-sm text-muted-foreground">
                How many kilometers between each preventive maintenance service
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="reminder">Reminder Threshold (KM)</Label>
              <Input
                id="reminder"
                type="number"
                value={reminderKm}
                onChange={(e) => setReminderKm(e.target.value)}
                placeholder="e.g., 1000"
                min="1"
              />
              <p className="text-sm text-muted-foreground">
                Show reminder when this many kilometers remain before service is due
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-amber-800 dark:text-amber-200">
                How it works
              </p>
              <p className="text-amber-700 dark:text-amber-300">
                With interval set to <strong>{parseInt(intervalKm).toLocaleString()} km</strong> and 
                reminder at <strong>{parseInt(reminderKm).toLocaleString()} km</strong>, you'll see a 
                warning when a vehicle reaches{" "}
                <strong>
                  {(parseInt(intervalKm) - parseInt(reminderKm)).toLocaleString()} km
                </strong>{" "}
                since its last service.
              </p>
            </div>
          </div>

          <Button onClick={handleSave} disabled={updateSetting.isPending}>
            <Save className="mr-2 h-4 w-4" />
            Save Settings
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Maintenance Types</CardTitle>
          <CardDescription>
            The system supports three types of maintenance records
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-lg border p-4">
              <h4 className="font-medium text-primary">Preventive Service</h4>
              <p className="mt-1 text-sm text-muted-foreground">
                Regular scheduled maintenance like oil changes, tire rotations, and inspections
              </p>
            </div>
            <div className="rounded-lg border p-4">
              <h4 className="font-medium text-amber-600">Repair</h4>
              <p className="mt-1 text-sm text-muted-foreground">
                Unscheduled repairs for mechanical issues, breakdowns, or wear and tear
              </p>
            </div>
            <div className="rounded-lg border p-4">
              <h4 className="font-medium text-destructive">Damage Repair</h4>
              <p className="mt-1 text-sm text-muted-foreground">
                Repairs linked to damage reports from accidents or customer incidents
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
