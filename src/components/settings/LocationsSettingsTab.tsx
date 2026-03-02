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
  useLocations,
  useCreateLocation,
  useUpdateLocation,
  useDeleteLocation,
  PickupLocation,
  SelfPickupAddress,
} from "@/hooks/use-locations";
import { useCurrency } from "@/hooks/use-currency";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Loader2, MapPin, Clock } from "lucide-react";

type Location = PickupLocation;

const emptyForm = {
  name: "",
  address: "",
  city: "",
  phone: "",
  email: "",
  pickup_fee: "",
  dropoff_fee: "",
  opening_time: "08:00",
  closing_time: "17:00",
  requires_customer_address: false,
  is_self_pickup: false,
  self_pickup_addresses: [] as SelfPickupAddress[],
};

export function LocationsSettingsTab() {
  const { t } = useTranslation();
  const { data: locations = [], isLoading } = useLocations();
  const createLocation = useCreateLocation();
  const updateLocation = useUpdateLocation();
  const deleteLocation = useDeleteLocation();
  const { formatSimple } = useCurrency();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [formData, setFormData] = useState({ ...emptyForm });

  const handleSubmit = async () => {
    if (!formData.name.trim()) {
      toast.error(t("settings.nameRequired", "Name is required"));
      return;
    }

    const pickupFee = formData.pickup_fee ? parseFloat(formData.pickup_fee) : 0;
    const dropoffFee = formData.dropoff_fee ? parseFloat(formData.dropoff_fee) : 0;

    try {
      if (editingLocation) {
        await updateLocation.mutateAsync({
          id: editingLocation.id,
          name: formData.name,
          address: formData.is_self_pickup ? null : (formData.address || null),
          city: formData.city || null,
          phone: formData.phone || null,
          email: formData.email || null,
          pickup_fee: pickupFee,
          dropoff_fee: dropoffFee,
          opening_time: formData.opening_time || "08:00",
          closing_time: formData.closing_time || "17:00",
          requires_customer_address: formData.is_self_pickup ? false : formData.requires_customer_address,
          is_self_pickup: formData.is_self_pickup,
          self_pickup_addresses: formData.is_self_pickup ? formData.self_pickup_addresses : [],
        });
        toast.success(t("settings.locationUpdated"));
      } else {
        await createLocation.mutateAsync({
          name: formData.name,
          address: formData.is_self_pickup ? null : (formData.address || null),
          city: formData.city || null,
          phone: formData.phone || null,
          email: formData.email || null,
          operating_hours: null,
          opening_time: formData.opening_time || "08:00",
          closing_time: formData.closing_time || "17:00",
          is_active: true,
          latitude: null,
          longitude: null,
          pickup_fee: pickupFee,
          dropoff_fee: dropoffFee,
          requires_customer_address: formData.is_self_pickup ? false : formData.requires_customer_address,
          is_self_pickup: formData.is_self_pickup,
          self_pickup_addresses: formData.is_self_pickup ? formData.self_pickup_addresses : [],
        });
        toast.success(t("settings.locationCreated"));
      }
      setDialogOpen(false);
      setEditingLocation(null);
      setFormData({ ...emptyForm });
    } catch (error) {
      toast.error(t("settings.locationSaveFailed"));
    }
  };

  const handleEdit = (location: Location) => {
    setEditingLocation(location);
    setFormData({
      name: location.name,
      address: location.address || "",
      city: location.city || "",
      phone: location.phone || "",
      email: location.email || "",
      pickup_fee: location.pickup_fee?.toString() || "0",
      dropoff_fee: location.dropoff_fee?.toString() || "0",
      opening_time: location.opening_time || "08:00",
      closing_time: location.closing_time || "17:00",
      requires_customer_address: location.requires_customer_address ?? false,
      is_self_pickup: location.is_self_pickup ?? false,
      self_pickup_addresses: location.self_pickup_addresses ?? [],
    });
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("settings.deleteLocation"))) return;
    try {
      await deleteLocation.mutateAsync(id);
      toast.success(t("settings.locationDeleted"));
    } catch (error) {
      toast.error(t("settings.locationDeleteFailed"));
    }
  };

  const handleToggleActive = async (location: Location) => {
    try {
      await updateLocation.mutateAsync({
        id: location.id,
        is_active: !location.is_active,
      });
    } catch (error) {
      toast.error(t("settings.locationUpdateFailed"));
    }
  };

  const formatFee = (fee: number | null) => {
    if (!fee || fee === 0) return <Badge variant="secondary">{t("common.free")}</Badge>;
    return formatSimple(fee);
  };

  const addSelfPickupAddress = () => {
    setFormData((prev) => ({
      ...prev,
      self_pickup_addresses: [...prev.self_pickup_addresses, { label: "", address: "" }],
    }));
  };

  const removeSelfPickupAddress = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      self_pickup_addresses: prev.self_pickup_addresses.filter((_, i) => i !== idx),
    }));
  };

  const updateSelfPickupAddress = (idx: number, field: keyof SelfPickupAddress, value: string) => {
    setFormData((prev) => ({
      ...prev,
      self_pickup_addresses: prev.self_pickup_addresses.map((a, i) =>
        i === idx ? { ...a, [field]: value } : a
      ),
    }));
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              {t("settings.pickupLocations")}
            </CardTitle>
            <CardDescription>
              {t("settings.pickupLocationsDescription")}
            </CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              setEditingLocation(null);
              setFormData({ ...emptyForm });
            }
          }}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-1" />
                {t("settings.addLocation")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingLocation ? t("settings.editLocation") : t("settings.addLocation")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("settings.locationName")} *</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>

                {/* Self Pickup toggle */}
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <Label htmlFor="is-self-pickup" className="cursor-pointer">
                      {t("settings.selfPickup", "Self Pickup")}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {t("settings.selfPickupHint", "Customers pick up the vehicle at your address(es)")}
                    </p>
                  </div>
                  <Switch
                    id="is-self-pickup"
                    checked={formData.is_self_pickup}
                    onCheckedChange={(checked) => {
                      setFormData({
                        ...formData,
                        is_self_pickup: checked,
                        requires_customer_address: checked ? false : formData.requires_customer_address,
                        self_pickup_addresses: checked && formData.self_pickup_addresses.length === 0
                          ? [{ label: "", address: "" }]
                          : formData.self_pickup_addresses,
                      });
                    }}
                  />
                </div>

                {/* Self-pickup addresses list */}
                {formData.is_self_pickup && (
                  <div className="space-y-3 rounded-lg border p-3">
                    <Label>{t("settings.selfPickupAddresses", "Pickup Addresses")}</Label>
                    {formData.self_pickup_addresses.map((addr, idx) => (
                      <div key={idx} className="space-y-2 rounded-md bg-muted/50 p-2">
                        <div className="flex items-center gap-2">
                          <Input
                            placeholder={t("settings.addressLabel", "Label (e.g. Airport Office)")}
                            value={addr.label}
                            onChange={(e) => updateSelfPickupAddress(idx, "label", e.target.value)}
                            className="flex-1"
                          />
                          {formData.self_pickup_addresses.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive shrink-0"
                              onClick={() => removeSelfPickupAddress(idx)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                        <Input
                          placeholder={t("settings.fullAddress", "Full address")}
                          value={addr.address}
                          onChange={(e) => updateSelfPickupAddress(idx, "address", e.target.value)}
                        />
                      </div>
                    ))}
                    <Button type="button" variant="outline" size="sm" onClick={addSelfPickupAddress} className="w-full">
                      <Plus className="h-3.5 w-3.5 mr-1" />
                      {t("settings.addAddress", "Add Address")}
                    </Button>
                  </div>
                )}

                {/* Standard address field - hidden when self-pickup */}
                {!formData.is_self_pickup && (
                  <>
                    <div className="space-y-2">
                      <Label>{t("settings.address", "Address")}</Label>
                      <Input
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        placeholder={t("settings.addressOptionalPlaceholder", "Leave empty if customer provides it")}
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-lg border p-3">
                      <div className="space-y-0.5">
                        <Label htmlFor="requires-customer-address" className="cursor-pointer">
                          {t("settings.askCustomerAddress", "Ask customer for address details")}
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          {t("settings.askCustomerAddressHint", "When enabled, customers will be asked to provide their address or hotel name during booking")}
                        </p>
                      </div>
                      <Switch
                        id="requires-customer-address"
                        checked={formData.requires_customer_address}
                        onCheckedChange={(checked) => setFormData({ ...formData, requires_customer_address: checked })}
                      />
                    </div>
                  </>
                )}

                <div className="space-y-2">
                  <Label>{t("settings.city")}</Label>
                  <Input
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t("common.phone", "Phone")}</Label>
                    <Input
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("common.email", "Email")}</Label>
                    <Input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t("settings.pickupFee")}</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.pickup_fee}
                      onChange={(e) => setFormData({ ...formData, pickup_fee: e.target.value })}
                      placeholder={t("settings.freeLabel")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("settings.dropoffFee")}</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.dropoff_fee}
                      onChange={(e) => setFormData({ ...formData, dropoff_fee: e.target.value })}
                      placeholder={t("settings.freeLabel")}
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("settings.leaveFeeZeroHint")}
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {t("settings.openingTime", "Opening time")}
                    </Label>
                    <Input
                      type="time"
                      value={formData.opening_time}
                      onChange={(e) => setFormData({ ...formData, opening_time: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {t("settings.closingTime", "Closing time")}
                    </Label>
                    <Input
                      type="time"
                      value={formData.closing_time}
                      onChange={(e) => setFormData({ ...formData, closing_time: e.target.value })}
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("settings.operatingHoursHint", "Locations will only be available for pickup/dropoff within these hours.")}
                </p>
                <Button onClick={handleSubmit} className="w-full">
                  {editingLocation ? t("common.update") : t("common.create")}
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
            <p>{t("settings.noLocationsYet")}</p>
            <p className="text-sm">{t("settings.addLocationsHint")}</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings.locations")}</TableHead>
                <TableHead>{t("settings.address", "Address")}</TableHead>
                <TableHead>{t("settings.hours", "Hours")}</TableHead>
                <TableHead>{t("settings.pickupFee")}</TableHead>
                <TableHead>{t("settings.dropoffFee")}</TableHead>
                <TableHead>{t("common.active")}</TableHead>
                <TableHead className="w-24">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {locations.map((location) => (
                <TableRow key={location.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {location.name}
                      {location.is_self_pickup && (
                        <Badge variant="outline" className="text-xs">{t("settings.selfPickup", "Self Pickup")}</Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {location.is_self_pickup ? (
                      <span className="text-xs">
                        {(location.self_pickup_addresses || []).length} {t("settings.addressCount", "address(es)")}
                      </span>
                    ) : (
                      <>
                        {location.address || (location.requires_customer_address ? (
                          <Badge variant="outline" className="text-xs">{t("settings.customerProvides", "Customer provides")}</Badge>
                        ) : "—")}
                        {location.city && `, ${location.city}`}
                      </>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {location.opening_time || "08:00"} – {location.closing_time || "17:00"}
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
