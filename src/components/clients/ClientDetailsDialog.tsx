import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useUpdateClient, Client } from "@/hooks/use-clients";
import { useReservations, Reservation } from "@/hooks/use-reservations";
import { useContracts } from "@/hooks/use-contracts";
import { useInvoices } from "@/hooks/use-invoices";
import { useBusinessSettings } from "@/hooks/use-settings";
import { useVehicleInspections } from "@/hooks/use-vehicle-inspections";
import { useDamageReports } from "@/hooks/use-damage-reports";
import { ReservationDocumentsCard } from "./ReservationDocumentsCard";
import { ReservationDetailsDialog } from "@/components/reservations/ReservationDetailsDialog";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Phone,
  Mail,
  MapPin,
  Edit,
  Save,
  X,
  Car,
  Calendar,
  ChevronDown,
} from "lucide-react";

interface ClientDetailsDialogProps {
  client: Client | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ClientDetailsDialog({
  client,
  open,
  onOpenChange,
}: ClientDetailsDialogProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [expandedReservation, setExpandedReservation] = useState<string | null>(null);
  const [selectedReservation, setSelectedReservation] = useState<Reservation | null>(null);
  const [reservationDialogOpen, setReservationDialogOpen] = useState(false);
  const [editData, setEditData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    country: "",
    driver_license_number: "",
    notes: "",
  });

  const updateClient = useUpdateClient();
  const { data: allReservations = [] } = useReservations();
  const { data: allContracts = [] } = useContracts();
  const { data: allInvoices = [] } = useInvoices();
  const { data: settings = [] } = useBusinessSettings();
  const { data: allInspections = [] } = useVehicleInspections();
  const { data: allDamageReports = [] } = useDamageReports();

  // Get settings values
  const customTemplate = settings.find((s) => s.key === "contract_template")?.value;
  const companyName = settings.find((s) => s.key === "company_name")?.value || "Car Rental Company";
  const companyAddress = settings.find((s) => s.key === "company_address")?.value;
  const companyPhone = settings.find((s) => s.key === "company_phone")?.value;
  const companyEmail = settings.find((s) => s.key === "company_email")?.value;
  const taxRateSetting = settings.find((s) => s.key === "tax_rate")?.value;
  const taxRate = taxRateSetting ? parseFloat(taxRateSetting) : 0;
  const currencyCode = settings.find((s) => s.key === "currency")?.value || "EUR";

  // Filter reservations for this client
  const clientReservations = allReservations.filter(
    (r) => r.client_id === client?.id
  );

  // Helper functions
  const getContractForReservation = (reservationId: string) => {
    return allContracts.find((c) => c.reservation_id === reservationId);
  };

  const getInspectionsForReservation = (reservationId: string) => {
    return allInspections.filter((i) => i.reservation_id === reservationId);
  };

  const getDamageReportsForReservation = (reservationId: string) => {
    return allDamageReports.filter((d) => d.reservation_id === reservationId);
  };

  const getInvoicesForReservation = (reservationId: string) => {
    return allInvoices.filter((inv) => inv.reservation_id === reservationId);
  };

  const handleStartEdit = () => {
    if (client) {
      setEditData({
        first_name: client.first_name,
        last_name: client.last_name,
        email: client.email || "",
        phone: client.phone,
        address: client.address || "",
        city: client.city || "",
        country: client.country || "",
        driver_license_number: client.driver_license_number || "",
        notes: client.notes || "",
      });
      setIsEditing(true);
    }
  };

  const handleSave = async () => {
    if (!client) return;
    try {
      await updateClient.mutateAsync({
        id: client.id,
        ...editData,
      });
      toast.success("Client updated successfully");
      setIsEditing(false);
    } catch (error) {
      toast.error("Failed to update client");
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "bg-green-500/10 text-green-500 border-green-500/20";
      case "confirmed":
        return "bg-blue-500/10 text-blue-500 border-blue-500/20";
      case "pending":
        return "bg-yellow-500/10 text-yellow-500 border-yellow-500/20";
      case "completed":
        return "bg-gray-500/10 text-gray-500 border-gray-500/20";
      case "cancelled":
        return "bg-red-500/10 text-red-500 border-red-500/20";
      default:
        return "bg-gray-500/10 text-gray-500 border-gray-500/20";
    }
  };

  if (!client) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {client.first_name} {client.last_name}
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="details" className="flex-1 overflow-hidden flex flex-col">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="details">Client Details</TabsTrigger>
            <TabsTrigger value="history">
              Reservations ({clientReservations.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="flex-1 overflow-y-auto space-y-4 mt-4">
            <div className="flex justify-end">
              {isEditing ? (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={handleCancel}>
                    <X className="h-4 w-4 mr-1" />
                    Cancel
                  </Button>
                  <Button size="sm" onClick={handleSave} disabled={updateClient.isPending}>
                    <Save className="h-4 w-4 mr-1" />
                    Save
                  </Button>
                </div>
              ) : (
                <Button variant="outline" size="sm" onClick={handleStartEdit}>
                  <Edit className="h-4 w-4 mr-1" />
                  Edit
                </Button>
              )}
            </div>

            {isEditing ? (
              <div className="grid gap-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>First Name</Label>
                    <Input
                      value={editData.first_name}
                      onChange={(e) =>
                        setEditData({ ...editData, first_name: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Last Name</Label>
                    <Input
                      value={editData.last_name}
                      onChange={(e) =>
                        setEditData({ ...editData, last_name: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Phone</Label>
                    <Input
                      value={editData.phone}
                      onChange={(e) =>
                        setEditData({ ...editData, phone: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={editData.email}
                      onChange={(e) =>
                        setEditData({ ...editData, email: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Address</Label>
                  <Input
                    value={editData.address}
                    onChange={(e) =>
                      setEditData({ ...editData, address: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>City</Label>
                    <Input
                      value={editData.city}
                      onChange={(e) =>
                        setEditData({ ...editData, city: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Country</Label>
                    <Input
                      value={editData.country}
                      onChange={(e) =>
                        setEditData({ ...editData, country: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Driver License Number</Label>
                  <Input
                    value={editData.driver_license_number}
                    onChange={(e) =>
                      setEditData({ ...editData, driver_license_number: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Notes</Label>
                  <Textarea
                    value={editData.notes}
                    onChange={(e) =>
                      setEditData({ ...editData, notes: e.target.value })
                    }
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <Card>
                  <CardContent className="pt-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      <span>{client.phone}</span>
                    </div>
                    {client.email && (
                      <div className="flex items-center gap-2 text-sm">
                        <Mail className="h-4 w-4 text-muted-foreground" />
                        <span>{client.email}</span>
                      </div>
                    )}
                    {(client.address || client.city || client.country) && (
                      <div className="flex items-center gap-2 text-sm">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                        <span>
                          {[client.address, client.city, client.country]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {client.driver_license_number && (
                  <Card>
                    <CardContent className="pt-4">
                      <div className="text-sm">
                        <span className="text-muted-foreground">Driver License: </span>
                        <span className="font-medium">{client.driver_license_number}</span>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {client.notes && (
                  <Card>
                    <CardContent className="pt-4">
                      <div className="text-sm">
                        <span className="text-muted-foreground">Notes: </span>
                        <span>{client.notes}</span>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="history" className="flex-1 overflow-y-auto space-y-3 mt-4">
            {clientReservations.length === 0 ? (
              <div className="text-center text-muted-foreground py-8">
                No reservations found for this client.
              </div>
            ) : (
              clientReservations.map((reservation) => {
                const contract = getContractForReservation(reservation.id);
                const inspections = getInspectionsForReservation(reservation.id);
                const damageReports = getDamageReportsForReservation(reservation.id);
                const invoices = getInvoicesForReservation(reservation.id);
                const isExpanded = expandedReservation === reservation.id;

                const pickupInspection = inspections.find(
                  (i) => i.inspection_type === "pickup" || i.inspection_type === "check_out"
                );
                const returnInspection = inspections.find(
                  (i) => i.inspection_type === "return" || i.inspection_type === "check_in"
                );

                return (
                  <Card key={reservation.id} className="overflow-hidden">
                    <CardContent className="p-4">
                      <div
                        className="flex items-center justify-between cursor-pointer"
                        onClick={() =>
                          setExpandedReservation(isExpanded ? null : reservation.id)
                        }
                      >
                        <div className="flex items-center gap-3">
                          <Car className="h-5 w-5 text-muted-foreground" />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium">
                                {reservation.vehicles?.car_models?.brand}{" "}
                                {reservation.vehicles?.car_models?.model}
                              </span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedReservation(reservation);
                                  setReservationDialogOpen(true);
                                }}
                                className="font-mono text-xs text-primary hover:underline bg-muted px-1.5 py-0.5 rounded cursor-pointer"
                              >
                                {reservation.reservation_number}
                              </button>
                            </div>
                            <div className="text-sm text-muted-foreground flex items-center gap-2">
                              <Calendar className="h-3 w-3" />
                              {format(new Date(reservation.start_date), "MMM d, yyyy")} -{" "}
                              {format(new Date(reservation.end_date), "MMM d, yyyy")}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge className={getStatusColor(reservation.status)}>
                            {reservation.status}
                          </Badge>
                          <ChevronDown
                            className={`h-5 w-5 text-muted-foreground transition-transform ${
                              isExpanded ? "rotate-180" : ""
                            }`}
                          />
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-4 pt-4 border-t">
                          <ReservationDocumentsCard
                            reservation={reservation}
                            contract={contract}
                            client={client}
                            pickupInspection={pickupInspection}
                            returnInspection={returnInspection}
                            damageReports={damageReports}
                            invoices={invoices}
                            settings={{
                              companyName,
                              companyAddress,
                              companyPhone,
                              companyEmail,
                              customTemplate,
                              taxRate,
                              currencyCode,
                            }}
                          />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </TabsContent>
        </Tabs>

        {/* Reservation Details Dialog */}
        <ReservationDetailsDialog
          reservation={selectedReservation}
          open={reservationDialogOpen}
          onOpenChange={setReservationDialogOpen}
        />
      </DialogContent>
    </Dialog>
  );
}
