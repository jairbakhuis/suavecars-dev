import { useState } from "react";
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
  useLocations,
  useCreateLocation,
  useUpdateLocation,
  useDeleteLocation,
  PickupLocation,
} from "@/hooks/use-locations";
import { useCurrency } from "@/hooks/use-currency";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Loader2, MapPin } from "lucide-react";

type Location = PickupLocation;

export function LocationsSettingsTab() {
  const { data: locations = [], isLoading } = useLocations();
  const createLocation = useCreateLocation();
  const updateLocation = useUpdateLocation();
  const deleteLocation = useDeleteLocation();
  const { formatSimple } = useCurrency();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    address: "",
    city: "",
    phone: "",
    email: "",
    pickup_fee: "",
    dropoff_fee: "",
  });

  const handleSubmit = async () => {
    if (!formData.name.trim() || !formData.address.trim()) {
      toast.error("Name and address are required");
      return;
    }

    const pickupFee = formData.pickup_fee ? parseFloat(formData.pickup_fee) : 0;
    const dropoffFee = formData.dropoff_fee ? parseFloat(formData.dropoff_fee) : 0;

    try {
      if (editingLocation) {
        await updateLocation.mutateAsync({
          id: editingLocation.id,
          name: formData.name,
          address: formData.address,
          city: formData.city || null,
          phone: formData.phone || null,
          email: formData.email || null,
          pickup_fee: pickupFee,
          dropoff_fee: dropoffFee,
        });
        toast.success("Location updated");
      } else {
        await createLocation.mutateAsync({
          name: formData.name,
          address: formData.address,
          city: formData.city || null,
          phone: formData.phone || null,
          email: formData.email || null,
          operating_hours: null,
          is_active: true,
          latitude: null,
          longitude: null,
          pickup_fee: pickupFee,
          dropoff_fee: dropoffFee,
        });
        toast.success("Location created");
      }
      setDialogOpen(false);
      setEditingLocation(null);
      setFormData({ name: "", address: "", city: "", phone: "", email: "", pickup_fee: "", dropoff_fee: "" });
    } catch (error) {
      toast.error("Failed to save location");
    }
  };

  const handleEdit = (location: Location) => {
    setEditingLocation(location);
    setFormData({
      name: location.name,
      address: location.address,
      city: location.city || "",
      phone: location.phone || "",
      email: location.email || "",
      pickup_fee: location.pickup_fee?.toString() || "0",
      dropoff_fee: location.dropoff_fee?.toString() || "0",
    });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this location?")) return;
    try {
      await deleteLocation.mutateAsync(id);
      toast.success("Location deleted");
    } catch (error) {
      toast.error("Failed to delete location");
    }
  };

  const handleToggleActive = async (location: Location) => {
    try {
      await updateLocation.mutateAsync({
        id: location.id,
        is_active: !location.is_active,
      });
    } catch (error) {
      toast.error("Failed to update location");
    }
  };

  const formatFee = (fee: number | null) => {
    if (!fee || fee === 0) return <Badge variant="secondary">Free</Badge>;
    return formatSimple(fee);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Pickup & Drop-off Locations
            </CardTitle>
            <CardDescription>
              Manage locations where vehicles can be picked up and returned. Set fees to 0 for free pickup/drop-off.
            </CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              setEditingLocation(null);
              setFormData({ name: "", address: "", city: "", phone: "", email: "", pickup_fee: "", dropoff_fee: "" });
            }
          }}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-1" />
                Add Location
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>{editingLocation ? "Edit Location" : "Add Location"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Location Name *</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., Airport Terminal, Downtown Office"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Address *</Label>
                  <Input
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Full address"
                  />
                </div>
                <div className="space-y-2">
                  <Label>City</Label>
                  <Input
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    placeholder="City name"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Phone</Label>
                    <Input
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+1234567890"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="email@example.com"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Pickup Fee (€)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.pickup_fee}
                      onChange={(e) => setFormData({ ...formData, pickup_fee: e.target.value })}
                      placeholder="0 for free"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Drop-off Fee (€)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.dropoff_fee}
                      onChange={(e) => setFormData({ ...formData, dropoff_fee: e.target.value })}
                      placeholder="0 for free"
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Leave fees at 0 for free pickup/drop-off at this location
                </p>
                <Button onClick={handleSubmit} className="w-full">
                  {editingLocation ? "Update" : "Create"}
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
        ) : locations.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <MapPin className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>No locations configured yet.</p>
            <p className="text-sm">Add pickup and drop-off locations for your rental service.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Location</TableHead>
                <TableHead>Address</TableHead>
                <TableHead>Pickup Fee</TableHead>
                <TableHead>Drop-off Fee</TableHead>
                <TableHead>Active</TableHead>
                <TableHead className="w-24">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {locations.map((location) => (
                <TableRow key={location.id}>
                  <TableCell className="font-medium">{location.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {location.address}
                    {location.city && `, ${location.city}`}
                  </TableCell>
                  <TableCell>{formatFee(location.pickup_fee)}</TableCell>
                  <TableCell>{formatFee(location.dropoff_fee)}</TableCell>
                  <TableCell>
                    <Switch
                      checked={location.is_active ?? true}
                      onCheckedChange={() => handleToggleActive(location)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(location)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => handleDelete(location.id)}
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
