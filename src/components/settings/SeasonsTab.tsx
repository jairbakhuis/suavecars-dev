import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useSeasons,
  useCreateSeason,
  useUpdateSeason,
  useDeleteSeason,
  Season,
} from "@/hooks/use-settings";
import { toast } from "sonner";
import { format } from "date-fns";
import { Plus, Pencil, Trash2, Loader2, Calendar, TrendingUp, TrendingDown } from "lucide-react";

export function SeasonsTab() {
  const { t } = useTranslation();
  const { data: seasons = [], isLoading } = useSeasons();
  const createSeason = useCreateSeason();
  const updateSeason = useUpdateSeason();
  const deleteSeason = useDeleteSeason();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSeason, setEditingSeason] = useState<Season | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    start_date: "",
    end_date: "",
    rate_multiplier: "1.0",
  });

  const handleSubmit = async () => {
    if (!formData.name.trim() || !formData.start_date || !formData.end_date) {
      toast.error(t("settings.nameDatesRequired"));
      return;
    }

    const multiplier = parseFloat(formData.rate_multiplier);
    if (isNaN(multiplier) || multiplier <= 0) {
      toast.error(t("settings.rateMultiplierInvalid"));
      return;
    }

    if (formData.start_date > formData.end_date) {
      toast.error(t("settings.startBeforeEnd"));
      return;
    }

    try {
      if (editingSeason) {
        await updateSeason.mutateAsync({
          id: editingSeason.id,
          name: formData.name,
          start_date: formData.start_date,
          end_date: formData.end_date,
          rate_multiplier: multiplier,
        });
        toast.success(t("settings.seasonUpdated"));
      } else {
        await createSeason.mutateAsync({
          name: formData.name,
          start_date: formData.start_date,
          end_date: formData.end_date,
          rate_multiplier: multiplier,
        });
        toast.success(t("settings.seasonCreated"));
      }
      setDialogOpen(false);
      setEditingSeason(null);
      setFormData({ name: "", start_date: "", end_date: "", rate_multiplier: "1.0" });
    } catch (error) {
      toast.error(t("settings.seasonSaveFailed"));
    }
  };

  const handleEdit = (season: Season) => {
    setEditingSeason(season);
    setFormData({
      name: season.name,
      start_date: season.start_date,
      end_date: season.end_date,
      rate_multiplier: season.rate_multiplier.toString(),
    });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("settings.deleteSeason"))) return;
    try {
      await deleteSeason.mutateAsync(id);
      toast.success(t("settings.seasonDeleted"));
    } catch (error) {
      toast.error(t("settings.seasonDeleteFailed"));
    }
  };

  const handleToggleActive = async (season: Season) => {
    try {
      await updateSeason.mutateAsync({
        id: season.id,
        is_active: !season.is_active,
      });
    } catch (error) {
      toast.error(t("settings.seasonUpdateFailed"));
    }
  };

  const getMultiplierBadge = (multiplier: number) => {
    if (multiplier > 1) {
      const percent = Math.round((multiplier - 1) * 100);
      return (
        <Badge variant="destructive" className="gap-1">
          <TrendingUp className="h-3 w-3" />
          +{percent}%
        </Badge>
      );
    } else if (multiplier < 1) {
      const percent = Math.round((1 - multiplier) * 100);
      return (
        <Badge variant="secondary" className="gap-1 bg-green-500/10 text-green-600">
          <TrendingDown className="h-3 w-3" />
          -{percent}%
        </Badge>
      );
    }
    return <Badge variant="outline">{t("common.noChange")}</Badge>;
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              {t("settings.seasonalPricing")}
            </CardTitle>
            <CardDescription>
              {t("settings.seasonalPricingDescription")}
            </CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              setEditingSeason(null);
              setFormData({ name: "", start_date: "", end_date: "", rate_multiplier: "1.0" });
            }
          }}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-1" />
                {t("settings.addSeason")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingSeason ? t("settings.editSeason") : t("settings.addSeason")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("settings.seasonName")}</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t("settings.startDate")}</Label>
                    <Input
                      type="date"
                      value={formData.start_date}
                      onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("settings.endDate")}</Label>
                    <Input
                      type="date"
                      value={formData.end_date}
                      onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{t("settings.rateMultiplier")}</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formData.rate_multiplier}
                    onChange={(e) => setFormData({ ...formData, rate_multiplier: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("settings.rateMultiplierHint")}
                  </p>
                </div>

                {formData.rate_multiplier && (
                  <div className="p-3 bg-muted/50 rounded-lg">
                    <p className="text-sm font-medium mb-1">{t("settings.example")}:</p>
                    <p className="text-sm text-muted-foreground">
                      {t("settings.baseRate")} €50/{t("common.day")} → {" "}
                      <span className="font-medium text-foreground">
                        €{(50 * parseFloat(formData.rate_multiplier || "1")).toFixed(2)}/{t("common.day")}
                      </span>
                    </p>
                  </div>
                )}

                <Button onClick={handleSubmit} className="w-full">
                  {editingSeason ? t("common.update") : t("common.create")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : seasons.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Calendar className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>{t("settings.noSeasonsYet")}</p>
            <p className="text-sm">{t("settings.addSeasonsHint")}</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings.season")}</TableHead>
                <TableHead>{t("settings.period")}</TableHead>
                <TableHead>{t("settings.rateAdjustment")}</TableHead>
                <TableHead>{t("common.active")}</TableHead>
                <TableHead className="w-24">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {seasons.map((season) => (
                <TableRow key={season.id}>
                  <TableCell className="font-medium">{season.name}</TableCell>
                  <TableCell>
                    {format(new Date(season.start_date), "MMM d")} -{" "}
                    {format(new Date(season.end_date), "MMM d, yyyy")}
                  </TableCell>
                  <TableCell>{getMultiplierBadge(season.rate_multiplier)}</TableCell>
                  <TableCell>
                    <Switch
                      checked={season.is_active}
                      onCheckedChange={() => handleToggleActive(season)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(season)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => handleDelete(season.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
