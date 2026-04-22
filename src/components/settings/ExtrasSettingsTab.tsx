import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
import { Card, CardContent } from "@/components/ui/card";
import {
  useAllRentalExtras,
  useCreateRentalExtra,
  useUpdateRentalExtra,
  useDeleteRentalExtra,
  ExtraCategory,
  ExtraType,
} from "@/hooks/use-rental-extras";
import { IconPicker, renderIcon } from "@/components/ui/icon-picker";
import { Plus, Trash2, Edit, Package, Shield, Wrench, DollarSign, Users, Baby, Tag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export function ExtrasSettingsTab() {
  const { t } = useTranslation();
  const { data: extras = [], isLoading } = useAllRentalExtras();
  const createExtra = useCreateRentalExtra();
  const updateExtra = useUpdateRentalExtra();
  const deleteExtra = useDeleteRentalExtra();

  const CATEGORY_CONFIG: Record<
    ExtraCategory,
    { label: string; icon: React.ReactNode; color: string }
  > = {
    insurance: { label: t("settings.insurance"), icon: <Shield className="h-4 w-4" />, color: "text-blue-500" },
    equipment: { label: t("settings.equipment"), icon: <Package className="h-4 w-4" />, color: "text-green-500" },
    service: { label: t("settings.service"), icon: <Wrench className="h-4 w-4" />, color: "text-purple-500" },
    fee: { label: t("settings.fee"), icon: <DollarSign className="h-4 w-4" />, color: "text-orange-500" },
  };

  const TYPE_CONFIG: Record<ExtraType, { label: string; defaultName: string; defaultIcon: string | null; defaultCategory: ExtraCategory; icon: React.ReactNode }> = {
    additional_driver: {
      label: t("settings.typeAdditionalDriver", "Additional Driver"),
      defaultName: t("settings.typeAdditionalDriver", "Additional Driver"),
      defaultIcon: "Users",
      defaultCategory: "service",
      icon: <Users className="h-3 w-3" />,
    },
    child_seat: {
      label: t("settings.typeChildSeat", "Child Seat"),
      defaultName: t("settings.typeChildSeat", "Child Seat"),
      defaultIcon: "Baby",
      defaultCategory: "equipment",
      icon: <Baby className="h-3 w-3" />,
    },
    other: {
      label: t("settings.typeOther", "Other"),
      defaultName: "",
      defaultIcon: null,
      defaultCategory: "equipment",
      icon: <Tag className="h-3 w-3" />,
    },
  };

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    description: "",
    daily_rate: 0,
    flat_fee: 0,
    category: "equipment" as ExtraCategory,
    extra_type: "other" as ExtraType,
    is_active: true,
    icon: null as string | null,
  });

  const handleTypeChange = (newType: ExtraType) => {
    const config = TYPE_CONFIG[newType];
    setForm((prev) => ({
      ...prev,
      extra_type: newType,
      // Pre-fill defaults only when switching to a special type with empty/default values,
      // or always when switching away from "other" so admins see a sensible starting point.
      name: newType !== "other" && (!prev.name || prev.extra_type === "other") ? config.defaultName : prev.name,
      icon: newType !== "other" && !prev.icon ? config.defaultIcon : prev.icon,
      category: newType !== "other" ? config.defaultCategory : prev.category,
    }));
  };

  const handleSubmit = async () => {
    if (!form.name) {
      toast.error(t("settings.nameRequired"));
      return;
    }

    // Client-side guard: only one active special extra per type per tenant
    if (form.extra_type !== "other" && form.is_active) {
      const conflict = extras.find(
        (e) => e.extra_type === form.extra_type && e.is_active && e.id !== editingId
      );
      if (conflict) {
        toast.error(
          t("settings.specialTypeConflict", `You already have an active "${TYPE_CONFIG[form.extra_type].label}" extra ("${conflict.name}"). Deactivate it first.`)
        );
        return;
      }
    }

    try {
      if (editingId) {
        await updateExtra.mutateAsync({
          id: editingId,
          ...form,
          description: form.description || null,
        });
        toast.success(t("settings.extraUpdated"));
      } else {
        await createExtra.mutateAsync({
          ...form,
          description: form.description || null,
        });
        toast.success(t("settings.extraCreated"));
      }
      setDialogOpen(false);
      resetForm();
    } catch (error: any) {
      // Postgres unique-violation friendly message
      const msg = error?.message || "";
      if (msg.includes("rental_extras_one_special_per_tenant")) {
        toast.error(t("settings.specialTypeConflictGeneric", "Only one active extra of this type is allowed."));
      } else {
        toast.error(t("settings.extraSaveFailed"));
      }
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({ name: "", description: "", daily_rate: 0, flat_fee: 0, category: "equipment", extra_type: "other", is_active: true, icon: null });
  };

  const openEdit = (extra: typeof extras[0]) => {
    setEditingId(extra.id);
    setForm({
      name: extra.name,
      description: extra.description || "",
      daily_rate: extra.daily_rate,
      flat_fee: extra.flat_fee,
      category: extra.category as ExtraCategory,
      extra_type: (extra.extra_type as ExtraType) || "other",
      is_active: extra.is_active,
      icon: extra.icon ?? null,
    });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("settings.deleteExtra"))) return;
    try {
      await deleteExtra.mutateAsync(id);
      toast.success(t("settings.extraDeleted"));
    } catch (error) {
      toast.error(t("settings.extraDeleteFailed"));
    }
  };

  const columns = [
    {
      header: t("common.name"),
      cell: (row: typeof extras[0]) => (
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">
            {row.icon
              ? renderIcon(row.icon, "h-4 w-4")
              : row.category && (
                  <span className={CATEGORY_CONFIG[row.category as ExtraCategory]?.color}>
                    {CATEGORY_CONFIG[row.category as ExtraCategory]?.icon}
                  </span>
                )
            }
          </span>
          <span className="font-medium">{row.name}</span>
        </div>
      ),
    },
    {
      header: t("settings.type", "Type"),
      cell: (row: typeof extras[0]) => {
        const type = (row.extra_type as ExtraType) || "other";
        return (
          <Badge variant={type === "other" ? "outline" : "secondary"} className="gap-1">
            {TYPE_CONFIG[type].icon}
            {TYPE_CONFIG[type].label}
          </Badge>
        );
      },
    },
    {
      header: t("settings.category", "Category"),
      cell: (row: typeof extras[0]) =>
        row.category ? (
          <StatusBadge variant={row.category as "insurance" | "equipment" | "service" | "fee"}>
            {CATEGORY_CONFIG[row.category as ExtraCategory]?.label || row.category}
          </StatusBadge>
        ) : "-",
    },
    {
      header: t("settings.dailyRate"),
      cell: (row: typeof extras[0]) => row.daily_rate > 0 ? `${row.daily_rate}/${t("common.day")}` : "-",
    },
    {
      header: t("settings.flatFee"),
      cell: (row: typeof extras[0]) => row.flat_fee > 0 ? `${row.flat_fee}` : "-",
    },
    {
      header: t("common.status"),
      cell: (row: typeof extras[0]) => (
        <StatusBadge variant={row.is_active ? "available" : "cancelled"}>
          {row.is_active ? t("common.active") : t("common.inactive")}
        </StatusBadge>
      ),
    },
    {
      header: t("common.actions"),
      cell: (row: typeof extras[0]) => (
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); openEdit(row); }}>
            <Edit className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); handleDelete(row.id); }}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-medium">{t("settings.rentalExtras")}</h3>
          <p className="text-sm text-muted-foreground">{t("settings.rentalExtrasDescription")}</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              {t("settings.addExtra")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingId ? t("settings.editExtra") : t("settings.addExtra")}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label>{t("settings.type", "Type")} *</Label>
                <Select value={form.extra_type} onValueChange={(value) => handleTypeChange(value as ExtraType)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="additional_driver">
                      <span className="flex items-center gap-2"><Users className="h-4 w-4" />{t("settings.typeAdditionalDriver", "Additional Driver")}</span>
                    </SelectItem>
                    <SelectItem value="child_seat">
                      <span className="flex items-center gap-2"><Baby className="h-4 w-4" />{t("settings.typeChildSeat", "Child Seat")}</span>
                    </SelectItem>
                    <SelectItem value="other">
                      <span className="flex items-center gap-2"><Tag className="h-4 w-4" />{t("settings.typeOther", "Other")}</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
                {form.extra_type !== "other" && (
                  <p className="text-xs text-muted-foreground">
                    {t("settings.typeSpecialHint", "This type unlocks dedicated booking flows. Only one active extra of this type is allowed.")}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("common.name")} *</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>{t("settings.category", "Category")}</Label>
                <Select value={form.category} onValueChange={(value) => setForm({ ...form, category: value as ExtraCategory })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="insurance">{t("settings.insurance")}</SelectItem>
                    <SelectItem value="equipment">{t("settings.equipment")}</SelectItem>
                    <SelectItem value="service">{t("settings.service")}</SelectItem>
                    <SelectItem value="fee">{t("settings.fee")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Icon (optional)</Label>
                <IconPicker
                  value={form.icon}
                  onChange={(icon) => setForm({ ...form, icon })}
                  placeholder="Choose an icon for the website"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("settings.dailyRate")}</Label>
                  <Input type="number" value={form.daily_rate} onChange={(e) => setForm({ ...form, daily_rate: parseFloat(e.target.value) || 0 })} />
                </div>
                <div className="space-y-2">
                  <Label>{t("settings.flatFee")}</Label>
                  <Input type="number" value={form.flat_fee} onChange={(e) => setForm({ ...form, flat_fee: parseFloat(e.target.value) || 0 })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("common.description", "Description")}</Label>
                <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="flex items-center justify-between">
                <Label>{t("common.active")}</Label>
                <Switch checked={form.is_active} onCheckedChange={(checked) => setForm({ ...form, is_active: checked })} />
              </div>
              <Button onClick={handleSubmit} disabled={createExtra.isPending || updateExtra.isPending}>
                {editingId ? t("settings.updateExtra") : t("settings.createExtra")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
        {Object.entries(CATEGORY_CONFIG).map(([key, config]) => {
          const count = extras.filter((e) => e.category === key && e.is_active).length;
          return (
            <Card key={key}>
              <CardContent className="flex items-center gap-4 p-4">
                <div className={`rounded-full bg-muted p-3 ${config.color}`}>{config.icon}</div>
                <div>
                  <p className="text-sm text-muted-foreground">{config.label}</p>
                  <p className="text-2xl font-bold">{count}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <DataTable
        columns={columns}
        data={extras}
        emptyMessage={t("settings.noExtrasYet")}
        isLoading={isLoading}
      />
    </div>
  );
}

