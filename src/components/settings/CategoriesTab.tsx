import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  useCarCategories,
  useCreateCarCategory,
  useUpdateCarCategory,
  useDeleteCarCategory,
  useExtraCategories,
  useCreateExtraCategory,
  useUpdateExtraCategory,
  useDeleteExtraCategory,
  CarCategory,
  ExtraCategory,
} from "@/hooks/use-settings";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Loader2, Car, Package } from "lucide-react";
import { IconPicker, renderIcon } from "@/components/ui/icon-picker";

export function CategoriesTab() {
  return (
    <div className="space-y-6">
      <CarCategoriesCard />
      <ExtraCategoriesCard />
    </div>
  );
}

function CarCategoriesCard() {
  const { t } = useTranslation();
  const { data: categories = [], isLoading } = useCarCategories();
  const createCategory = useCreateCarCategory();
  const updateCategory = useUpdateCarCategory();
  const deleteCategory = useDeleteCarCategory();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CarCategory | null>(null);
  const [formData, setFormData] = useState({ name: "", description: "", icon: null as string | null });

  const handleSubmit = async () => {
    if (!formData.name.trim()) {
      toast.error(t("settings.nameRequired"));
      return;
    }

    try {
      if (editingCategory) {
        await updateCategory.mutateAsync({
          id: editingCategory.id,
          name: formData.name,
          description: formData.description || null,
          icon: formData.icon,
        });
        toast.success(t("settings.categoryUpdated"));
      } else {
        await createCategory.mutateAsync({
          name: formData.name,
          description: formData.description || null,
          icon: formData.icon,
          sort_order: categories.length + 1,
        });
        toast.success(t("settings.categoryCreated"));
      }
      setDialogOpen(false);
      setEditingCategory(null);
      setFormData({ name: "", description: "", icon: null });
    } catch (error) {
      toast.error(t("settings.categorySaveFailed"));
    }
  };

  const handleEdit = (category: CarCategory) => {
    setEditingCategory(category);
    setFormData({ name: category.name, description: category.description || "", icon: category.icon ?? null });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("settings.deleteCategory"))) return;
    try {
      await deleteCategory.mutateAsync(id);
      toast.success(t("settings.categoryDeleted"));
    } catch (error) {
      toast.error(t("settings.categoryDeleteFailed"));
    }
  };

  const handleToggleActive = async (category: CarCategory) => {
    try {
      await updateCategory.mutateAsync({
        id: category.id,
        is_active: !category.is_active,
      });
    } catch (error) {
      toast.error(t("settings.categoryUpdateFailed"));
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Car className="h-5 w-5" />
              {t("settings.carCategories")}
            </CardTitle>
            <CardDescription>{t("settings.carCategoriesDescription")}</CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              setEditingCategory(null);
              setFormData({ name: "", description: "", icon: null });
            }
          }}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4 mr-1" />
                {t("settings.addCategory")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingCategory ? t("settings.editCategory") : t("settings.addCategory")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("common.name")}</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("common.description", "Description")} ({t("settings.optional", "optional")})</Label>
                  <Input
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Icon ({t("settings.optional", "optional")})</Label>
                  <IconPicker
                    value={formData.icon}
                    onChange={(icon) => setFormData({ ...formData, icon })}
                    placeholder="Choose an icon for the website"
                  />
                </div>
                <Button onClick={handleSubmit} className="w-full">
                  {editingCategory ? t("common.update") : t("common.create")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center p-4">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("common.description", "Description")}</TableHead>
                <TableHead>Icon</TableHead>
                <TableHead>{t("common.active")}</TableHead>
                <TableHead className="w-24">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((category) => (
                <TableRow key={category.id}>
                  <TableCell className="font-medium capitalize">{category.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {category.description || "-"}
                  </TableCell>
                  <TableCell>
                    {category.icon ? (
                      <span className="text-muted-foreground">{renderIcon(category.icon, "h-4 w-4")}</span>
                    ) : "-"}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={category.is_active}
                      onCheckedChange={() => handleToggleActive(category)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(category)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => handleDelete(category.id)}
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

function ExtraCategoriesCard() {
  const { t } = useTranslation();
  const { data: categories = [], isLoading } = useExtraCategories();
  const createCategory = useCreateExtraCategory();
  const updateCategory = useUpdateExtraCategory();
  const deleteCategory = useDeleteExtraCategory();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ExtraCategory | null>(null);
  const [formData, setFormData] = useState({ name: "", description: "", icon: null as string | null });

  const handleSubmit = async () => {
    if (!formData.name.trim()) {
      toast.error(t("settings.nameRequired"));
      return;
    }

    try {
      if (editingCategory) {
        await updateCategory.mutateAsync({
          id: editingCategory.id,
          name: formData.name,
          description: formData.description || null,
          icon: formData.icon,
        });
        toast.success(t("settings.categoryUpdated"));
      } else {
        await createCategory.mutateAsync({
          name: formData.name,
          description: formData.description || null,
          icon: formData.icon,
          sort_order: categories.length + 1,
        });
        toast.success(t("settings.categoryCreated"));
      }
      setDialogOpen(false);
      setEditingCategory(null);
      setFormData({ name: "", description: "", icon: null });
    } catch (error) {
      toast.error(t("settings.categorySaveFailed"));
    }
  };

  const handleEdit = (category: ExtraCategory) => {
    setEditingCategory(category);
    setFormData({ name: category.name, description: category.description || "", icon: category.icon ?? null });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("settings.deleteCategory"))) return;
    try {
      await deleteCategory.mutateAsync(id);
      toast.success(t("settings.categoryDeleted"));
    } catch (error) {
      toast.error(t("settings.categoryDeleteFailed"));
    }
  };

  const handleToggleActive = async (category: ExtraCategory) => {
    try {
      await updateCategory.mutateAsync({
        id: category.id,
        is_active: !category.is_active,
      });
    } catch (error) {
      toast.error(t("settings.categoryUpdateFailed"));
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              {t("settings.extraCategories")}
            </CardTitle>
            <CardDescription>{t("settings.extraCategoriesDescription")}</CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              setEditingCategory(null);
              setFormData({ name: "", description: "", icon: null });
            }
          }}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4 mr-1" />
                {t("settings.addCategory")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingCategory ? t("settings.editCategory") : t("settings.addCategory")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("common.name")}</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("common.description", "Description")} ({t("settings.optional", "optional")})</Label>
                  <Input
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Icon ({t("settings.optional", "optional")})</Label>
                  <IconPicker
                    value={formData.icon}
                    onChange={(icon) => setFormData({ ...formData, icon })}
                    placeholder="Choose an icon for the website"
                  />
                </div>
                <Button onClick={handleSubmit} className="w-full">
                  {editingCategory ? t("common.update") : t("common.create")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center p-4">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("common.description", "Description")}</TableHead>
                <TableHead>Icon</TableHead>
                <TableHead>{t("common.active")}</TableHead>
                <TableHead className="w-24">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((category) => (
                <TableRow key={category.id}>
                  <TableCell className="font-medium capitalize">{category.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {category.description || "-"}
                  </TableCell>
                  <TableCell>
                    {category.icon ? (
                      <span className="text-muted-foreground">{renderIcon(category.icon, "h-4 w-4")}</span>
                    ) : "-"}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={category.is_active}
                      onCheckedChange={() => handleToggleActive(category)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(category)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => handleDelete(category.id)}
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
