import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useCommunicationReminders,
  useCreateCommunicationReminder,
  useUpdateCommunicationReminder,
  useDeleteCommunicationReminder,
  CommunicationReminder,
} from "@/hooks/use-communication-reminders";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Loader2, Mail } from "lucide-react";

export function CommunicationSettingsTab() {
  const { t } = useTranslation();
  const { data: reminders = [], isLoading } = useCommunicationReminders();
  const createReminder = useCreateCommunicationReminder();
  const updateReminder = useUpdateCommunicationReminder();
  const deleteReminder = useDeleteCommunicationReminder();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<CommunicationReminder | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    reminder_type: "before_pickup",
    time_value: 24,
    time_unit: "hours",
    email_subject: "",
    email_body: "",
  });

  const resetForm = () => {
    setFormData({
      name: "",
      reminder_type: "before_pickup",
      time_value: 24,
      time_unit: "hours",
      email_subject: "",
      email_body: "",
    });
    setEditingReminder(null);
  };

  const handleSubmit = async () => {
    if (!formData.name.trim() || !formData.email_subject.trim() || !formData.email_body.trim()) {
      toast.error(t("communication.fieldRequired", "Please fill in all required fields"));
      return;
    }

    try {
      if (editingReminder) {
        await updateReminder.mutateAsync({
          id: editingReminder.id,
          ...formData,
        });
        toast.success(t("communication.reminderUpdated", "Reminder updated"));
      } else {
        await createReminder.mutateAsync(formData);
        toast.success(t("communication.reminderCreated", "Reminder created"));
      }
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error(t("communication.saveFailed", "Failed to save reminder"));
    }
  };

  const handleEdit = (reminder: CommunicationReminder) => {
    setEditingReminder(reminder);
    setFormData({
      name: reminder.name,
      reminder_type: reminder.reminder_type,
      time_value: reminder.time_value,
      time_unit: reminder.time_unit,
      email_subject: reminder.email_subject,
      email_body: reminder.email_body,
    });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("communication.deleteConfirm", "Delete this reminder?"))) return;
    try {
      await deleteReminder.mutateAsync(id);
      toast.success(t("communication.reminderDeleted", "Reminder deleted"));
    } catch (error) {
      toast.error(t("communication.deleteFailed", "Failed to delete reminder"));
    }
  };

  const handleToggleActive = async (reminder: CommunicationReminder) => {
    try {
      await updateReminder.mutateAsync({
        id: reminder.id,
        is_active: !reminder.is_active,
      });
    } catch (error) {
      toast.error(t("communication.updateFailed", "Failed to update reminder"));
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="h-5 w-5" />
          {t("communication.title", "Email Reminders")}
        </CardTitle>
        <CardDescription>
          {t("communication.description", "Configure automated email reminders sent to clients before pickup or dropoff.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {t("communication.hint", "Reminders are sent automatically based on the configured timing. You can also send them manually from the client details.")}
          </p>
          <Dialog
            open={dialogOpen}
            onOpenChange={(open) => {
              setDialogOpen(open);
              if (!open) resetForm();
            }}
          >
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4 mr-1" />
                {t("communication.addReminder", "Add Reminder")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>
                  {editingReminder
                    ? t("communication.editReminder", "Edit Reminder")
                    : t("communication.addReminder", "Add Reminder")}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("communication.reminderName", "Name")} *</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Pickup Reminder"
                  />
                </div>

                <div className="space-y-2">
                  <Label>{t("communication.reminderType", "Type")} *</Label>
                  <Select
                    value={formData.reminder_type}
                    onValueChange={(v) => setFormData({ ...formData, reminder_type: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="before_pickup">
                        {t("communication.beforePickup", "Before Pickup")}
                      </SelectItem>
                      <SelectItem value="before_dropoff">
                        {t("communication.beforeDropoff", "Before Dropoff")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>{t("communication.timeValue", "Time Before")} *</Label>
                    <Input
                      type="number"
                      min={1}
                      value={formData.time_value}
                      onChange={(e) =>
                        setFormData({ ...formData, time_value: parseInt(e.target.value) || 1 })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("communication.timeUnit", "Unit")} *</Label>
                    <Select
                      value={formData.time_unit}
                      onValueChange={(v) => setFormData({ ...formData, time_unit: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="hours">
                          {t("communication.hours", "Hours")}
                        </SelectItem>
                        <SelectItem value="days">
                          {t("communication.days", "Days")}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>{t("communication.emailSubject", "Email Subject")} *</Label>
                  <Input
                    value={formData.email_subject}
                    onChange={(e) => setFormData({ ...formData, email_subject: e.target.value })}
                    placeholder="Reminder: Your rental starts soon"
                  />
                </div>

                <div className="space-y-2">
                  <Label>{t("communication.emailBody", "Email Body")} *</Label>
                  <Textarea
                    value={formData.email_body}
                    onChange={(e) => setFormData({ ...formData, email_body: e.target.value })}
                    placeholder="Dear {{client_name}}, this is a reminder..."
                    rows={6}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("communication.placeholders", "Available placeholders:")}{" "}
                    <code className="bg-muted px-1 rounded">{"{{client_name}}"}</code>{" "}
                    <code className="bg-muted px-1 rounded">{"{{vehicle}}"}</code>{" "}
                    <code className="bg-muted px-1 rounded">{"{{start_date}}"}</code>{" "}
                    <code className="bg-muted px-1 rounded">{"{{end_date}}"}</code>{" "}
                    <code className="bg-muted px-1 rounded">{"{{start_time}}"}</code>{" "}
                    <code className="bg-muted px-1 rounded">{"{{end_time}}"}</code>{" "}
                    <code className="bg-muted px-1 rounded">{"{{location}}"}</code>
                  </p>
                </div>

                <Button onClick={handleSubmit} className="w-full">
                  {editingReminder ? t("common.update") : t("common.create")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("communication.reminderName", "Name")}</TableHead>
              <TableHead>{t("communication.reminderType", "Type")}</TableHead>
              <TableHead>{t("communication.timing", "Timing")}</TableHead>
              <TableHead>{t("common.active")}</TableHead>
              <TableHead className="w-24">{t("common.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reminders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  {t("communication.noReminders", "No reminders configured yet.")}
                </TableCell>
              </TableRow>
            ) : (
              reminders.map((reminder) => (
                <TableRow key={reminder.id}>
                  <TableCell className="font-medium">{reminder.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {reminder.reminder_type === "before_pickup"
                        ? t("communication.beforePickup", "Before Pickup")
                        : t("communication.beforeDropoff", "Before Dropoff")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {reminder.time_value}{" "}
                    {reminder.time_unit === "hours"
                      ? t("communication.hours", "hours")
                      : t("communication.days", "days")}{" "}
                    {t("communication.before", "before")}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={reminder.is_active}
                      onCheckedChange={() => handleToggleActive(reminder)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(reminder)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => handleDelete(reminder.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
