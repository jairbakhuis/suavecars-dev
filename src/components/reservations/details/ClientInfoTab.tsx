import { useState } from "react";
import { format } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { Client, useUpdateClient } from "@/hooks/use-clients";
import { Reservation } from "@/hooks/use-reservations";
import {
  Calendar as CalendarIcon,
  CreditCard,
  Edit2,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Save,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";

interface ClientInfoTabProps {
  client: Client | undefined;
  reservation?: Reservation;
  onUpdate: () => void;
}

export function ClientInfoTab({ client, reservation, onUpdate }: ClientInfoTabProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    country: "",
    date_of_birth: null as Date | null,
    id_type: "",
    id_number: "",
    driver_license_number: "",
    driver_license_expiry: null as Date | null,
    notes: "",
  });

  const updateClient = useUpdateClient();

  const handleStartEdit = () => {
    if (!client) return;
    setEditData({
      first_name: client.first_name,
      last_name: client.last_name,
      email: client.email || "",
      phone: client.phone,
      address: client.address || "",
      city: client.city || "",
      country: client.country || "",
      date_of_birth: client.date_of_birth ? new Date(client.date_of_birth) : null,
      id_type: client.id_type || "",
      id_number: client.id_number || "",
      driver_license_number: client.driver_license_number || "",
      driver_license_expiry: client.driver_license_expiry
        ? new Date(client.driver_license_expiry)
        : null,
      notes: client.notes || "",
    });
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (!client) return;
    if (!editData.first_name?.trim() || !editData.last_name?.trim() || !editData.phone?.trim()) {
      toast.error("First name, last name and phone are required");
      return;
    }
    if (!editData.date_of_birth) {
      toast.error("Date of birth is required");
      return;
    }

    try {
      await updateClient.mutateAsync({
        id: client.id,
        first_name: editData.first_name,
        last_name: editData.last_name,
        email: editData.email || null,
        phone: editData.phone,
        address: editData.address || null,
        city: editData.city || null,
        country: editData.country || null,
        date_of_birth: editData.date_of_birth
          ? format(editData.date_of_birth, "yyyy-MM-dd")
          : null,
        id_type: editData.id_type || null,
        id_number: editData.id_number || null,
        driver_license_number: editData.driver_license_number || null,
        driver_license_expiry: editData.driver_license_expiry
          ? format(editData.driver_license_expiry, "yyyy-MM-dd")
          : null,
        notes: editData.notes || null,
      });
      toast.success("Client information updated");
      setIsEditing(false);
      onUpdate();
    } catch (error) {
      console.error("Error updating client:", error);
      toast.error("Failed to update client");
    }
  };

  if (!client) {
    return (
      <Card>
        <CardContent className="py-6">
          <p className="text-center text-muted-foreground">
            No client information available
          </p>
        </CardContent>
      </Card>
    );
  }

  if (isEditing) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-4 w-4" />
              Edit Client Information
            </CardTitle>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={handleCancelEdit}>
                <X className="mr-1 h-4 w-4" />
                Cancel
              </Button>
              <Button size="sm" onClick={handleSave} disabled={updateClient.isPending}>
                {updateClient.isPending ? (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1 h-4 w-4" />
                )}
                Save
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>First Name *</Label>
              <Input
                value={editData.first_name}
                onChange={(e) =>
                  setEditData((prev) => ({ ...prev, first_name: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Last Name *</Label>
              <Input
                value={editData.last_name}
                onChange={(e) =>
                  setEditData((prev) => ({ ...prev, last_name: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                value={editData.email}
                onChange={(e) =>
                  setEditData((prev) => ({ ...prev, email: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Phone *</Label>
              <Input
                value={editData.phone}
                onChange={(e) =>
                  setEditData((prev) => ({ ...prev, phone: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Date of Birth *</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !editData.date_of_birth && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {editData.date_of_birth
                    ? format(editData.date_of_birth, "PPP")
                    : "Select date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={editData.date_of_birth || undefined}
                  onSelect={(date) =>
                    setEditData((prev) => ({ ...prev, date_of_birth: date || null }))
                  }
                  disabled={(date) => date > new Date()}
                  captionLayout="dropdown-buttons"
                  fromYear={1930}
                  toYear={new Date().getFullYear()}
                  initialFocus
                  className="p-3 pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          </div>

          <Separator />

          <div className="grid md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Address</Label>
              <Input
                value={editData.address}
                onChange={(e) =>
                  setEditData((prev) => ({ ...prev, address: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>City</Label>
              <Input
                value={editData.city}
                onChange={(e) =>
                  setEditData((prev) => ({ ...prev, city: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Country</Label>
              <Input
                value={editData.country}
                onChange={(e) =>
                  setEditData((prev) => ({ ...prev, country: e.target.value }))
                }
              />
            </div>
          </div>

          <Separator />

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>ID Type</Label>
              <Input
                value={editData.id_type}
                onChange={(e) =>
                  setEditData((prev) => ({ ...prev, id_type: e.target.value }))
                }
                placeholder="Passport, National ID, etc."
              />
            </div>
            <div className="space-y-2">
              <Label>ID Number</Label>
              <Input
                value={editData.id_number}
                onChange={(e) =>
                  setEditData((prev) => ({ ...prev, id_number: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Driver License Number</Label>
              <Input
                value={editData.driver_license_number}
                onChange={(e) =>
                  setEditData((prev) => ({
                    ...prev,
                    driver_license_number: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>License Expiry Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !editData.driver_license_expiry && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {editData.driver_license_expiry
                      ? format(editData.driver_license_expiry, "PPP")
                      : "Select date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={editData.driver_license_expiry || undefined}
                    onSelect={(date) =>
                      setEditData((prev) => ({
                        ...prev,
                        driver_license_expiry: date || null,
                      }))
                    }
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Notes</Label>
            <Textarea
              value={editData.notes}
              onChange={(e) =>
                setEditData((prev) => ({ ...prev, notes: e.target.value }))
              }
              rows={3}
            />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <User className="h-4 w-4" />
            Client Information
          </CardTitle>
          <Button variant="outline" size="sm" onClick={handleStartEdit}>
            <Edit2 className="mr-1 h-4 w-4" />
            Edit
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <Label className="text-muted-foreground">Full Name</Label>
            <p className="font-medium text-lg">
              {client.first_name} {client.last_name}
            </p>
          </div>
          <div>
            <Label className="text-muted-foreground">Date of Birth</Label>
            <p className="font-medium">
              {client.date_of_birth
                ? format(new Date(client.date_of_birth), "PPP")
                : "Not provided"}
            </p>
          </div>
        </div>

        <Separator />

        <div className="grid md:grid-cols-2 gap-4">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-muted-foreground" />
            <div>
              <Label className="text-muted-foreground">Email</Label>
              <p className="font-medium">{client.email || "Not provided"}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-muted-foreground" />
            <div>
              <Label className="text-muted-foreground">Phone</Label>
              <p className="font-medium">{client.phone}</p>
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <MapPin className="h-4 w-4 text-muted-foreground mt-1" />
          <div>
            <Label className="text-muted-foreground">Address</Label>
            <p className="font-medium">
              {[client.address, client.city, client.country]
                .filter(Boolean)
                .join(", ") || "Not provided"}
            </p>
          </div>
        </div>

        <Separator />

        <div className="grid md:grid-cols-2 gap-4">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-muted-foreground" />
            <div>
              <Label className="text-muted-foreground">ID Type</Label>
              <p className="font-medium capitalize">
                {client.id_type || "Not provided"}
              </p>
            </div>
          </div>
          <div>
            <Label className="text-muted-foreground">ID Number</Label>
            <p className="font-medium">{client.id_number || "Not provided"}</p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <Label className="text-muted-foreground">Driver License #</Label>
            <p className="font-medium">
              {client.driver_license_number || "Not provided"}
            </p>
          </div>
          <div>
            <Label className="text-muted-foreground">License Expiry</Label>
            <p className="font-medium">
              {client.driver_license_expiry
                ? format(new Date(client.driver_license_expiry), "PPP")
                : "Not provided"}
            </p>
          </div>
        </div>

        {client.notes && (
          <>
            <Separator />
            <div>
              <Label className="text-muted-foreground">Notes</Label>
              <p className="text-sm mt-1">{client.notes}</p>
            </div>
          </>
        )}

        {reservation?.has_separate_biller && (
          <>
            <Separator />
            <div className="space-y-3">
              <Label className="text-muted-foreground font-medium flex items-center gap-1">
                <CreditCard className="h-3.5 w-3.5" />
                Biller Information
              </Label>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Biller Name</Label>
                  <p className="font-medium">{reservation.biller_name || "Not provided"}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Biller Email</Label>
                  <p className="font-medium">{reservation.biller_email || "Not provided"}</p>
                </div>
              </div>
              {reservation.biller_address && (
                <div>
                  <Label className="text-muted-foreground">Biller Address</Label>
                  <p className="font-medium">{reservation.biller_address}</p>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
