import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useConfigOptions,
  useCreateConfigOption,
  useUpdateConfigOption,
  useDeleteConfigOption,
  ConfigOption,
} from "@/hooks/use-settings";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Loader2, Fuel, Cog, Shield, IdCard } from "lucide-react";
import { IconPicker, renderIcon } from "@/components/ui/icon-picker";

const OPTION_CATEGORIES = [
  { key: "fuel_type", labelKey: "settings.fuelTypes", icon: Fuel, descriptionKey: "settings.fuelTypesDesc" },
  { key: "transmission", labelKey: "settings.transmissionTypes", icon: Cog, descriptionKey: "settings.transmissionTypesDesc" },
  { key: "insurance_type", labelKey: "settings.insuranceTypes", icon: Shield, descriptionKey: "settings.insuranceTypesDesc" },
  { key: "id_type", labelKey: "settings.idDocumentTypes", icon: IdCard, descriptionKey: "settings.idDocumentTypesDesc" },
];

export function ConfigOptionsTab() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("settings.dropdownOptions")}</CardTitle>
        <CardDescription>
          {t("settings.dropdownOptionsDescription")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="fuel_type">
          <TabsList className="flex-wrap h-auto gap-1 mb-4">
            {OPTION_CATEGORIES.map((cat) => (
              <TabsTrigger key={cat.key} value={cat.key} className="gap-1">
                <cat.icon className="h-4 w-4" />
                {t(cat.labelKey)}
              </TabsTrigger>
            ))}
          </TabsList>

          {OPTION_CATEGORIES.map((cat) => (
            <TabsContent key={cat.key} value={cat.key}>
              <OptionsTable category={cat.key} descriptionKey={cat.descriptionKey} />
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
}

function OptionsTable({ category, descriptionKey }: { category: string; descriptionKey: string }) {
  const { t } = useTranslation();
  const { data: options = [], isLoading } = useConfigOptions(category);
  const createOption = useCreateConfigOption();
  const updateOption = useUpdateConfigOption();
  const deleteOption = useDeleteConfigOption();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingOption, setEditingOption] = useState<ConfigOption | null>(null);
  const [formData, setFormData] = useState({ value: "", label: "", icon: null as string | null });

  const handleSubmit = async () => {
    if (!formData.value.trim() || !formData.label.trim()) {
      toast.error(t("settings.valueLabelRequired"));
      return;
    }

    try {
      if (editingOption) {
        await updateOption.mutateAsync({
          id: editingOption.id,
          value: formData.value.toLowerCase().replace(/\s+/g, "_"),
          label: formData.label,
          icon: formData.icon,
        });
        toast.success(t("settings.optionUpdated"));
      } else {
        await createOption.mutateAsync({
          category,
          value: formData.value.toLowerCase().replace(/\s+/g, "_"),
          label: formData.label,
          icon: formData.icon,
          sort_order: options.length + 1,
        });
        toast.success(t("settings.optionCreated"));
      }
      setDialogOpen(false);
      setEditingOption(null);
      setFormData({ value: "", label: "", icon: null });
    } catch (error) {
      toast.error(t("settings.optionSaveFailed"));
    }
  };

  const handleEdit = (option: ConfigOption) => {
    setEditingOption(option);
    setFormData({ value: option.value, label: option.label, icon: option.icon ?? null });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("settings.deleteOption"))) return;
    try {
      await deleteOption.mutateAsync(id);
      toast.success(t("settings.optionDeleted"));
    } catch (error) {
      toast.error(t("settings.optionDeleteFailed"));
    }
  };

  const handleToggleActive = async (option: ConfigOption) => {
    try {
      await updateOption.mutateAsync({
        id: option.id,
        is_active: !option.is_active,
      });
    } catch (error) {
      toast.error(t("settings.optionUpdateFailed"));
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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{t(descriptionKey)}</p>
        <Dialog open={dialogOpen} onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setEditingOption(null);
            setFormData({ value: "", label: "", icon: null });
          }
        }}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4 mr-1" />
              {t("settings.addOption")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingOption ? t("settings.editOption") : t("settings.addOption")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{t("settings.displayLabel")}</Label>
                <Input
                  value={formData.label}
                  onChange={(e) => setFormData({ ...formData, label: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("settings.valueIdentifier")}</Label>
                <Input
                  value={formData.value}
                  onChange={(e) => setFormData({ ...formData, value: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  {t("settings.valueIdentifierHint")}
                </p>
              </div>
              <div className="space-y-2">
                <Label>Icon (optional)</Label>
                <IconPicker
                  value={formData.icon}
                  onChange={(icon) => setFormData({ ...formData, icon })}
                  placeholder="Choose an icon"
                />
              </div>
              <Button onClick={handleSubmit} className="w-full">
                {editingOption ? t("common.update") : t("common.create")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("settings.displayLabel")}</TableHead>
            <TableHead>{t("settings.valueIdentifier")}</TableHead>
            <TableHead>Icon</TableHead>
            <TableHead>{t("common.active")}</TableHead>
            <TableHead className="w-24">{t("common.actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {options.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground">
                {t("settings.noOptionsConfigured")}
              </TableCell>
            </TableRow>
          ) : (
            options.map((option) => (
              <TableRow key={option.id}>
                <TableCell className="font-medium">{option.label}</TableCell>
                <TableCell className="text-muted-foreground font-mono text-sm">
                  {option.value}
                </TableCell>
                <TableCell>
                  {option.icon ? (
                    <span className="text-muted-foreground">{renderIcon(option.icon, "h-4 w-4")}</span>
                  ) : "-"}
                </TableCell>
                <TableCell>
                  <Switch
                    checked={option.is_active}
                    onCheckedChange={() => handleToggleActive(option)}
                  />
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => handleEdit(option)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      onClick={() => handleDelete(option.id)}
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
    </div>
  );
}
