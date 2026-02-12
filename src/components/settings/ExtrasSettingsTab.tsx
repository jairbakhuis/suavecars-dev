import { useState } from "react";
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
} from "@/hooks/use-rental-extras";
import { Plus, Trash2, Edit, Package, Shield, Wrench, DollarSign } from "lucide-react";
import { toast } from "sonner";

const CATEGORY_CONFIG: Record<
  ExtraCategory,
  { label: string; icon: React.ReactNode; color: string }
> = {
  insurance: {
    label: "Insurance",
    icon: <Shield className="h-4 w-4" />,
    color: "text-blue-500",
  },
  equipment: {
    label: "Equipment",
    icon: <Package className="h-4 w-4" />,
    color: "text-green-500",
  },
  service: {
    label: "Service",
    icon: <Wrench className="h-4 w-4" />,
    color: "text-purple-500",
  },
  fee: {
    label: "Fee",
    icon: <DollarSign className="h-4 w-4" />,
    color: "text-orange-500",
  },
};

export function ExtrasSettingsTab() {
  const { data: extras = [], isLoading } = useAllRentalExtras();
  const createExtra = useCreateRentalExtra();
  const updateExtra = useUpdateRentalExtra();
  const deleteExtra = useDeleteRentalExtra();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    description: "",
    daily_rate: 0,
    flat_fee: 0,
    category: "equipment" as ExtraCategory,
    is_active: true,
  });

  const handleSubmit = async () => {
    if (!form.name) {
      toast.error("Please enter a name");
      return;
    }

    try {
      if (editingId) {
        await updateExtra.mutateAsync({
          id: editingId,
          ...form,
          description: form.description || null,
        });
        toast.success("Extra updated");
      } else {
        await createExtra.mutateAsync({
          ...form,
          description: form.description || null,
        });
        toast.success("Extra created");
      }
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error("Failed to save extra");
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      name: "",
      description: "",
      daily_rate: 0,
      flat_fee: 0,
      category: "equipment",
      is_active: true,
    });
  };

  const openEdit = (extra: typeof extras[0]) => {
    setEditingId(extra.id);
    setForm({
      name: extra.name,
      description: extra.description || "",
      daily_rate: extra.daily_rate,
      flat_fee: extra.flat_fee,
      category: extra.category as ExtraCategory,
      is_active: extra.is_active,
    });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this extra?")) return;
    try {
      await deleteExtra.mutateAsync(id);
      toast.success("Extra deleted");
    } catch (error) {
      toast.error("Failed to delete extra");
    }
  };

  const columns = [
    {
      header: "Name",
      cell: (row: typeof extras[0]) => (
        <div className="flex items-center gap-2">
          {row.category && (
            <span className={CATEGORY_CONFIG[row.category as ExtraCategory]?.color}>
              {CATEGORY_CONFIG[row.category as ExtraCategory]?.icon}
            </span>
          )}
          <span className="font-medium">{row.name}</span>
        </div>
      ),
    },
    {
      header: "Category",
      cell: (row: typeof extras[0]) =>
        row.category ? (
          <StatusBadge variant={row.category as "insurance" | "equipment" | "service" | "fee"}>
            {CATEGORY_CONFIG[row.category as ExtraCategory]?.label || row.category}
          </StatusBadge>
        ) : (
          "-"
        ),
    },
    {
      header: "Daily Rate",
      cell: (row: typeof extras[0]) =>
        row.daily_rate > 0 ? `$${row.daily_rate}/day` : "-",
    },
    {
      header: "Flat Fee",
      cell: (row: typeof extras[0]) =>
        row.flat_fee > 0 ? `$${row.flat_fee}` : "-",
    },
    {
      header: "Status",
      cell: (row: typeof extras[0]) => (
        <StatusBadge variant={row.is_active ? "available" : "cancelled"}>
          {row.is_active ? "Active" : "Inactive"}
        </StatusBadge>
      ),
    },
    {
      header: "Actions",
      cell: (row: typeof extras[0]) => (
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              openEdit(row);
            }}
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(row.id);
            }}
          >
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
          <h3 className="text-lg font-medium">Rental Extras & Add-ons</h3>
          <p className="text-sm text-muted-foreground">
            Manage additional services, insurance, and fees
          </p>
        </div>
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Add Extra
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingId ? "Edit Extra" : "Add New Extra"}
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label>Name *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., GPS Navigation"
                />
              </div>
              <div className="space-y-2">
                <Label>Category</Label>
                <Select
                  value={form.category}
                  onValueChange={(value) =>
                    setForm({ ...form, category: value as ExtraCategory })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="insurance">Insurance</SelectItem>
                    <SelectItem value="equipment">Equipment</SelectItem>
                    <SelectItem value="service">Service</SelectItem>
                    <SelectItem value="fee">Fee</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Daily Rate ($)</Label>
                  <Input
                    type="number"
                    value={form.daily_rate}
                    onChange={(e) =>
                      setForm({ ...form, daily_rate: parseFloat(e.target.value) || 0 })
                    }
                    placeholder="0"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Flat Fee ($)</Label>
                  <Input
                    type="number"
                    value={form.flat_fee}
                    onChange={(e) =>
                      setForm({ ...form, flat_fee: parseFloat(e.target.value) || 0 })
                    }
                    placeholder="0"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Brief description of this extra..."
                />
              </div>
              <div className="flex items-center justify-between">
                <Label>Active</Label>
                <Switch
                  checked={form.is_active}
                  onCheckedChange={(checked) =>
                    setForm({ ...form, is_active: checked })
                  }
                />
              </div>
              <Button
                onClick={handleSubmit}
                disabled={createExtra.isPending || updateExtra.isPending}
              >
                {editingId ? "Update Extra" : "Create Extra"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Quick stats */}
      <div className="grid gap-4 sm:grid-cols-4">
        {Object.entries(CATEGORY_CONFIG).map(([key, config]) => {
          const count = extras.filter((e) => e.category === key && e.is_active).length;
          return (
            <Card key={key}>
              <CardContent className="flex items-center gap-4 p-4">
                <div className={`rounded-full bg-muted p-3 ${config.color}`}>
                  {config.icon}
                </div>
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
        emptyMessage="No extras configured yet. Add your first rental extra!"
        isLoading={isLoading}
      />
    </div>
  );
}