import { useState, useRef, useEffect } from "react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUpdateClient, Client } from "@/hooks/use-clients";
import { useReservations, Reservation } from "@/hooks/use-reservations";
import { useContracts } from "@/hooks/use-contracts";
import { useInvoices } from "@/hooks/use-invoices";
import { useBusinessSettings } from "@/hooks/use-settings";
import { useTenant } from "@/contexts/TenantContext";
import { useVehicleInspections } from "@/hooks/use-vehicle-inspections";
import { useDamageReports } from "@/hooks/use-damage-reports";
import { useCommunicationReminders } from "@/hooks/use-communication-reminders";
import { ReservationDocumentsCard } from "./ReservationDocumentsCard";
import { ReservationDetailsDialog } from "@/components/reservations/ReservationDetailsDialog";
import { CustomerExceptionsTab } from "./CustomerExceptionsTab";
import { ClientAttachmentsTab } from "./ClientAttachmentsTab";
import { ClientQuotesSection } from "./ClientQuotesSection";
import { supabase } from "@/integrations/supabase/client";
import { useClientOrganisations, useUnlinkClientFromOrg } from "@/hooks/use-organisations";
import { format } from "date-fns";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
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
  CreditCard,
  Upload,
  ExternalLink,
  Send,
  Building2,
  Paperclip,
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
  const { t } = useTranslation();
  const [isEditing, setIsEditing] = useState(false);
  const [expandedReservation, setExpandedReservation] = useState<string | null>(null);
  const [selectedReservation, setSelectedReservation] = useState<Reservation | null>(null);
  const [reservationDialogOpen, setReservationDialogOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [licenseImagePreview, setLicenseImagePreview] = useState<string | null>(null);
  const [signedLicenseUrl, setSignedLicenseUrl] = useState<string | null>(null);
  const [sendingReminder, setSendingReminder] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Generate signed URL for private driver license images
  useEffect(() => {
    const resolveSignedUrl = async () => {
      if (!client?.driver_license_image_url) {
        setSignedLicenseUrl(null);
        return;
      }

      let storagePath = client.driver_license_image_url;

      // If it's a full URL pointing to our bucket, extract the storage path
      if (storagePath.startsWith("http")) {
        const bucketSegment = "/driver-license-images/";
        const idx = storagePath.indexOf(bucketSegment);
        if (idx !== -1) {
          storagePath = storagePath.substring(idx + bucketSegment.length);
        } else {
          // External URL not from our bucket — use directly
          setSignedLicenseUrl(storagePath);
          return;
        }
      }

      // Generate a signed URL (valid for 1 hour)
      const { data, error } = await supabase.storage
        .from("driver-license-images")
        .createSignedUrl(storagePath, 3600);
      if (error) {
        console.error("Failed to generate signed URL for license image:", error);
        setSignedLicenseUrl(null);
      } else if (data?.signedUrl) {
        setSignedLicenseUrl(data.signedUrl);
      }
    };
    resolveSignedUrl();
  }, [client?.driver_license_image_url]);
  const [editData, setEditData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    country: "",
    driver_license_number: "",
    driver_license_expiry: "",
    date_of_birth: "",
    notes: "",
  });

  const updateClient = useUpdateClient();
  const { data: allReservations = [] } = useReservations();
  const { data: allContracts = [] } = useContracts();
  const { data: allInvoices = [] } = useInvoices();
  const { data: settings = [] } = useBusinessSettings();
  const { tenantName } = useTenant();
  const { data: allInspections = [] } = useVehicleInspections();
  const { data: allDamageReports = [] } = useDamageReports();
  const { data: reminders = [] } = useCommunicationReminders();
  const activeReminders = reminders.filter((r) => r.is_active);
  const { data: clientOrgs = [] } = useClientOrganisations(client?.id);
  const unlinkOrg = useUnlinkClientFromOrg();

  const handleSendReminder = async (reminderId: string, reservationId: string) => {
    if (!client?.email) {
      toast.error(t("communication.noEmail"));
      return;
    }
    setSendingReminder(`${reminderId}-${reservationId}`);
    try {
      const { data, error } = await supabase.functions.invoke("send-reminder-emails", {
        body: { reminderId, reservationId },
      });
      if (error) throw error;
      toast.success(t("communication.reminderSent"));
    } catch (error) {
      console.error("Send reminder error:", error);
      toast.error(t("communication.reminderSendFailed"));
    } finally {
      setSendingReminder(null);
    }
  };

  // Get settings values
  const customTemplate = settings.find((s) => s.key === "contract_template")?.value;
  const companyName = settings.find((s) => s.key === "business_name")?.value || tenantName || "Rental Company";
  const companyAddress = settings.find((s) => s.key === "business_address")?.value;
  const companyPhone = settings.find((s) => s.key === "business_phone")?.value || settings.find((s) => s.key === "whatsapp_number")?.value;
  const companyEmail = settings.find((s) => s.key === "business_email")?.value;
  const companyKvk = settings.find((s) => s.key === "company_kvk")?.value;
  const companyCrib = settings.find((s) => s.key === "company_crib")?.value;
  const taxRateSetting = settings.find((s) => s.key === "tax_rate")?.value;
  const taxRate = taxRateSetting ? parseFloat(taxRateSetting) : 0;
  const ratesIncludeTax = settings.find((s) => s.key === "rates_include_tax")?.value === "true";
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
        driver_license_expiry: client.driver_license_expiry || "",
        date_of_birth: client.date_of_birth || "",
        notes: client.notes || "",
      });
      setLicenseImagePreview(null);
      setIsEditing(true);
    }
  };

  const handleLicenseImageUpload = async (file: File) => {
    if (!client) return;
    setUploadingImage(true);
    try {
      const fileExt = file.name.split(".").pop();
      const filePath = `${client.id}/license.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("driver-license-images")
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Store file path - use signed URLs to view
      await updateClient.mutateAsync({
        id: client.id,
        driver_license_image_url: filePath,
      });

      setLicenseImagePreview(URL.createObjectURL(file));
      toast.success("License image uploaded");
    } catch (error) {
      console.error("Upload error:", error);
      toast.error("Failed to upload license image");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSave = async () => {
    if (!client) return;
    if (!editData.first_name?.trim() || !editData.last_name?.trim() || !editData.phone?.trim()) {
      toast.error("First name, last name and phone are required");
      return;
    }
    const phoneDigits = (editData.phone || "").replace(/[^\d]/g, "");
    if (phoneDigits.length < 7) {
      toast.error("Please enter a valid phone number (not just the country code)");
      return;
    }
    if (!editData.date_of_birth) {
      toast.error("Date of birth is required");
      return;
    }
    try {
      const payload: Record<string, unknown> = {
        id: client.id,
        first_name: editData.first_name.trim(),
        last_name: editData.last_name.trim(),
        email: editData.email?.trim() || null,
        phone: editData.phone.trim(),
        address: editData.address?.trim() || null,
        city: editData.city?.trim() || null,
        country: editData.country?.trim() || null,
        driver_license_number: editData.driver_license_number?.trim() || null,
        driver_license_expiry: editData.driver_license_expiry || null,
        date_of_birth: editData.date_of_birth,
        notes: editData.notes?.trim() || null,
      };
      await updateClient.mutateAsync(payload as any);
      toast.success("Client updated successfully");
      setIsEditing(false);
    } catch (error: any) {
      const msg = error?.message || error?.toString() || "Unknown error";
      console.error("Client update error:", error);
      if (msg.includes("unique") || msg.includes("duplicate")) {
        toast.error("A client with this name and date of birth already exists");
      } else {
        toast.error(`Failed to update client: ${msg}`);
      }
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setLicenseImagePreview(null);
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
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="details">Client Details</TabsTrigger>
            <TabsTrigger value="history">
              Reservations ({clientReservations.length})
            </TabsTrigger>
            <TabsTrigger value="quotes">Quotes</TabsTrigger>
            <TabsTrigger value="exceptions">Special Pricing</TabsTrigger>
            <TabsTrigger value="attachments">
              <Paperclip className="h-3.5 w-3.5 mr-1" />
              Attachments
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="flex-1 overflow-y-auto space-y-4 mt-4">
            {/* Linked Organisations */}
            {clientOrgs.length > 0 && (
              <div className="space-y-2">
                <span className="text-sm font-medium text-muted-foreground">Linked Organisations</span>
                <div className="flex flex-wrap gap-2">
                  {clientOrgs.map((co: any) => (
                    <Badge key={co.id} variant="secondary" className="flex items-center gap-1">
                      <Building2 className="h-3 w-3" />
                      {co.organisation?.name || "Unknown"}
                      {!isEditing && (
                        <button
                          className="ml-1 text-muted-foreground hover:text-destructive"
                          onClick={() => {
                            if (confirm(`Unlink from ${co.organisation?.name}?`)) {
                              unlinkOrg.mutate({ organisationId: co.organisation_id, clientId: client!.id });
                            }
                          }}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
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
                  <Label>Date of Birth *</Label>
                  <Input
                    type="date"
                    value={editData.date_of_birth}
                    onChange={(e) =>
                      setEditData({ ...editData, date_of_birth: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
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
                    <Label>License Expiry Date</Label>
                    <Input
                      type="date"
                      value={editData.driver_license_expiry}
                      onChange={(e) =>
                        setEditData({ ...editData, driver_license_expiry: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Driver License Image</Label>
                  <div className="flex items-center gap-3">
                    {(licenseImagePreview || signedLicenseUrl) && (
                      <img
                        src={licenseImagePreview || signedLicenseUrl || ""}
                        alt="License"
                        className="h-16 w-24 object-cover rounded border"
                      />
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleLicenseImageUpload(file);
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="h-4 w-4 mr-1" />
                      {uploadingImage ? "Uploading..." : "Upload"}
                    </Button>
                  </div>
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
                    {client.date_of_birth && (
                      <div className="flex items-center gap-2 text-sm">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        <span className="text-muted-foreground">Date of Birth:</span>
                        <span>{format(new Date(client.date_of_birth + "T00:00:00"), "MMM d, yyyy")}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <CreditCard className="h-4 w-4 text-muted-foreground" />
                      Driver License
                    </div>
                    {client.driver_license_number ? (
                      <div className="text-sm">
                        <span className="text-muted-foreground">Number: </span>
                        <span className="font-medium">{client.driver_license_number}</span>
                      </div>
                    ) : (
                      <div className="text-sm text-muted-foreground">No license number on file</div>
                    )}
                    {client.driver_license_expiry && (
                      <div className="text-sm">
                        <span className="text-muted-foreground">Expires: </span>
                        <span className="font-medium">
                          {format(new Date(client.driver_license_expiry + "T00:00:00"), "MMM d, yyyy")}
                        </span>
                      </div>
                    )}
                    {signedLicenseUrl ? (
                      <div className="mt-2">
                        <a
                          href={signedLicenseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block"
                        >
                          <img
                            src={signedLicenseUrl}
                            alt="Driver License"
                            className="h-24 w-36 object-cover rounded border hover:opacity-80 transition-opacity cursor-pointer"
                          />
                          <span className="text-xs text-primary flex items-center gap-1 mt-1">
                            <ExternalLink className="h-3 w-3" /> View full size
                          </span>
                        </a>
                      </div>
                    ) : (
                      <div className="text-sm text-muted-foreground">No license image uploaded</div>
                    )}
                  </CardContent>
                </Card>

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
                        <div className="mt-4 pt-4 border-t space-y-3">
                          {activeReminders.length > 0 && (
                            <div className="flex justify-end">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={sendingReminder !== null}
                                  >
                                    <Send className="h-4 w-4 mr-1" />
                                    {sendingReminder?.endsWith(reservation.id)
                                      ? t("communication.sendingReminder")
                                      : t("communication.sendReminder")}
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  {activeReminders.map((reminder) => (
                                    <DropdownMenuItem
                                      key={reminder.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleSendReminder(reminder.id, reservation.id);
                                      }}
                                    >
                                      <Mail className="h-4 w-4 mr-2" />
                                      {reminder.name}
                                    </DropdownMenuItem>
                                  ))}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          )}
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
                              ratesIncludeTax,
                              currencyCode,
                              kvk: companyKvk,
                              cribNumber: companyCrib,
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

          <TabsContent value="quotes" className="flex-1 overflow-y-auto mt-4">
            <ClientQuotesSection clientId={client.id} clientName={`${client.first_name} ${client.last_name}`} />
          </TabsContent>

          <TabsContent value="attachments" className="flex-1 overflow-y-auto mt-4">
            <ClientAttachmentsTab clientId={client.id} />
          </TabsContent>

          <TabsContent value="exceptions" className="flex-1 overflow-y-auto mt-4">
            <CustomerExceptionsTab
              clientId={client.id}
              clientName={`${client.first_name} ${client.last_name}`}
            />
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
