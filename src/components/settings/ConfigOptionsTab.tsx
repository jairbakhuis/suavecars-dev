import { useState } from "react";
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

const OPTION_CATEGORIES = [
  { key: "fuel_type", label: "Fuel Types", icon: Fuel, description: "Types of fuel for vehicles" },
  { key: "transmission", label: "Transmission", icon: Cog, description: "Vehicle transmission types" },
  { key: "insurance_type", label: "Insurance Types", icon: Shield, description: "Available insurance options" },
  { key: "id_type", label: "ID Document Types", icon: IdCard, description: "Accepted identification documents" },
];

export function ConfigOptionsTab() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Dropdown Options</CardTitle>
        <CardDescription>
          Manage the options available in dropdown menus throughout the application
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="fuel_type">
          <TabsList className="flex-wrap h-auto gap-1 mb-4">
            {OPTION_CATEGORIES.map((cat) => (
              <TabsTrigger key={cat.key} value={cat.key} className="gap-1">
                <cat.icon className="h-4 w-4" />
                {cat.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {OPTION_CATEGORIES.map((cat) => (
            <TabsContent key={cat.key} value={cat.key}>
              <OptionsTable category={cat.key} description={cat.description} />
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
}

function OptionsTable({ category, description }: { category: string; description: string }) {
  const { data: options = [], isLoading } = useConfigOptions(category);
  const createOption = useCreateConfigOption();
  const updateOption = useUpdateConfigOption();
  const deleteOption = useDeleteConfigOption();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingOption, setEditingOption] = useState<ConfigOption | null>(null);
  const [formData, setFormData] = useState({ value: "", label: "" });

  const handleSubmit = async () => {
    if (!formData.value.trim() || !formData.label.trim()) {
      toast.error("Value and label are required");
      return;
    }

    try {
      if (editingOption) {
        await updateOption.mutateAsync({
          id: editingOption.id,
          value: formData.value.toLowerCase().replace(/\s+/g, "_"),
          label: formData.label,
        });
        toast.success("Option updated");
      } else {
        await createOption.mutateAsync({
          category,
          value: formData.value.toLowerCase().replace(/\s+/g, "_"),
          label: formData.label,
          sort_order: options.length + 1,
        });
        toast.success("Option created");
      }
      setDialogOpen(false);
      setEditingOption(null);
      setFormData({ value: "", label: "" });
    } catch (error) {
      toast.error("Failed to save option");
    }
  };

  const handleEdit = (option: ConfigOption) => {
    setEditingOption(option);
    setFormData({ value: option.value, label: option.label });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this option?")) return;
    try {
      await deleteOption.mutateAsync(id);
      toast.success("Option deleted");
    } catch (error) {
      toast.error("Failed to delete option");
    }
  };

  const handleToggleActive = async (option: ConfigOption) => {
    try {
      await updateOption.mutateAsync({
        id: option.id,
        is_active: !option.is_active,
      });
    } catch (error) {
      toast.error("Failed to update option");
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
        <p className="text-sm text-muted-foreground">{description}</p>
        <Dialog open={dialogOpen} onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setEditingOption(null);
            setFormData({ value: "", label: "" });
          }
        }}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4 mr-1" />
              Add Option
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingOption ? "Edit Option" : "Add Option"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Display Label</Label>
                <Input
                  value={formData.label}
                  onChange={(e) => setFormData({ ...formData, label: e.target.value })}
                  placeholder="e.g., Automatic, Diesel, Passport"
                />
              </div>
              <div className="space-y-2">
                <Label>Value (system identifier)</Label>
                <Input
                  value={formData.value}
                  onChange={(e) => setFormData({ ...formData, value: e.target.value })}
                  placeholder="e.g., automatic, diesel, passport"
                />
                <p className="text-xs text-muted-foreground">
                  Will be stored as lowercase with underscores
                </p>
              </div>
              <Button onClick={handleSubmit} className="w-full">
                {editingOption ? "Update" : "Create"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Label</TableHead>
            <TableHead>Value</TableHead>
            <TableHead>Active</TableHead>
            <TableHead className="w-24">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {options.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="text-center text-muted-foreground">
                No options configured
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
