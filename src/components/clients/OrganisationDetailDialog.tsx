import { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import {
  Organisation,
  useUpdateOrganisation,
  useOrganisationClients,
  useLinkClientToOrg,
  useUnlinkClientFromOrg,
} from "@/hooks/use-organisations";
import { useClients, Client } from "@/hooks/use-clients";
import { useReservations } from "@/hooks/use-reservations";
import { useInvoices } from "@/hooks/use-invoices";
import { OrganisationForm } from "./OrganisationForm";
import { useCurrency } from "@/hooks/use-currency";
import { format } from "date-fns";
import { formatReservationDateTime } from "@/lib/date-time-utils";
import {
  AlertTriangle,
  Building2,
  Edit,
  Link,
  Plus,
  Save,
  Unlink,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface OrganisationDetailDialogProps {
  organisation: Organisation | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OrganisationDetailDialog({
  organisation,
  open,
  onOpenChange,
}: OrganisationDetailDialogProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [linkClientId, setLinkClientId] = useState("");

  const updateOrg = useUpdateOrganisation();
  const { data: orgClients = [] } = useOrganisationClients(organisation?.id);
  const { data: clients = [] } = useClients();
  const { data: allReservations = [] } = useReservations();
  const { data: allInvoices = [] } = useInvoices();
  const linkClient = useLinkClientToOrg();
  const unlinkClient = useUnlinkClientFromOrg();
  const { format: formatCurrency } = useCurrency();

  const linkedClientIds = orgClients.map((oc) => oc.client_id);
  const availableClients = clients.filter((c) => !linkedClientIds.includes(c.id));
  const linkedClients = clients.filter((c) => linkedClientIds.includes(c.id));

  // Missing billing details warning
  const missingDetails = organisation && (!organisation.address || !organisation.tax_id);

  // Reservation history - two sections
  const billedReservations = useMemo(() => {
    if (!organisation) return [];
    return allReservations.filter(
      (r: any) => r.billing_organisation_id === organisation.id
    );
  }, [allReservations, organisation]);

  const linkedClientReservations = useMemo(() => {
    if (!organisation || linkedClientIds.length === 0) return [];
    const billedIds = new Set(billedReservations.map((r) => r.id));
    return allReservations.filter(
      (r) =>
        linkedClientIds.includes(r.client_id) && !billedIds.has(r.id)
    );
  }, [allReservations, linkedClientIds, billedReservations, organisation]);

  // Summary
  const allOrgReservations = [...billedReservations, ...linkedClientReservations];
  const totalReservations = allOrgReservations.length;
  const totalInvoiced = useMemo(() => {
    const resIds = new Set(allOrgReservations.map((r) => r.id));
    return allInvoices
      .filter((inv) => resIds.has(inv.reservation_id))
      .reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
  }, [allInvoices, allOrgReservations]);
  const totalOutstanding = useMemo(() => {
    const resIds = new Set(allOrgReservations.map((r) => r.id));
    return allInvoices
      .filter((inv) => resIds.has(inv.reservation_id) && inv.payment_status !== "paid")
      .reduce((sum, inv) => sum + (inv.total_amount || 0) - (inv.amount_paid || 0), 0);
  }, [allInvoices, allOrgReservations]);

  const handleSave = async (data: any) => {
    if (!organisation) return;
    try {
      await updateOrg.mutateAsync({ id: organisation.id, ...data });
      toast.success("Organisation updated");
      setIsEditing(false);
    } catch {
      toast.error("Failed to update organisation");
    }
  };

  const handleLinkClient = async () => {
    if (!organisation || !linkClientId) return;
    try {
      await linkClient.mutateAsync({
        organisationId: organisation.id,
        clientId: linkClientId,
      });
      toast.success("Client linked");
      setLinkClientId("");
    } catch {
      toast.error("Failed to link client");
    }
  };

  const handleUnlinkClient = async (clientId: string) => {
    if (!organisation) return;
    try {
      await unlinkClient.mutateAsync({
        organisationId: organisation.id,
        clientId,
      });
      toast.success("Client unlinked");
    } catch {
      toast.error("Failed to unlink client");
    }
  };

  const getClientName = (clientId: string) => {
    const c = clients.find((cl) => cl.id === clientId);
    return c ? `${c.first_name} ${c.last_name}` : clientId;
  };

  const renderReservationRow = (r: any) => {
    const clientName = getClientName(r.client_id);
    const vehicle = r.vehicles;
    const vehicleLabel = vehicle?.car_models
      ? `${vehicle.car_models.brand} ${vehicle.car_models.model}`
      : r.vehicle_id;
    return (
      <div
        key={r.id}
        className="flex items-center justify-between py-2 px-3 rounded-md bg-muted/50 text-sm"
      >
        <div className="space-y-0.5">
          <div className="font-medium">{r.reservation_number}</div>
          <div className="text-xs text-muted-foreground">
            {clientName} • {vehicleLabel}
          </div>
          <div className="text-xs text-muted-foreground">
            {formatReservationDateTime(new Date(r.start_date), "MMM d")} –{" "}
            {formatReservationDateTime(new Date(r.end_date), "MMM d, yyyy")}
          </div>
        </div>
        <div className="text-right">
          <div className="font-medium">{formatCurrency(r.total_amount)}</div>
          <Badge variant="outline" className="text-xs">
            {r.status}
          </Badge>
        </div>
      </div>
    );
  };

  if (!organisation) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            {organisation.name}
          </DialogTitle>
        </DialogHeader>

        {missingDetails && (
          <Alert variant="destructive" className="border-yellow-500/50 bg-yellow-500/10">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription className="flex items-center justify-between">
              <span>
                This organisation is missing{" "}
                {!organisation.address && !organisation.tax_id
                  ? "billing address and tax number"
                  : !organisation.address
                  ? "billing address"
                  : "tax number"}
                .
              </span>
              <Button
                variant="link"
                size="sm"
                className="text-yellow-700 p-0 h-auto"
                onClick={() => setIsEditing(true)}
              >
                Complete profile →
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <Tabs defaultValue="details" className="flex-1 overflow-hidden flex flex-col">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="clients">
              Linked Clients ({linkedClients.length})
            </TabsTrigger>
            <TabsTrigger value="history">
              Reservations ({totalReservations})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="flex-1 overflow-y-auto mt-4">
            {isEditing ? (
              <OrganisationForm
                initialData={organisation}
                onSubmit={handleSave}
                isLoading={updateOrg.isPending}
                submitLabel="Save Changes"
              />
            ) : (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                    <Edit className="h-4 w-4 mr-1" /> Edit
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Name:</span>
                    <p className="font-medium">{organisation.name}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Email:</span>
                    <p className="font-medium">{organisation.email}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Industry:</span>
                    <p>{organisation.industry || "-"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Phone:</span>
                    <p>{organisation.phone || "-"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Address:</span>
                    <p>{organisation.address || "-"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Tax ID:</span>
                    <p>{organisation.tax_id || "-"}</p>
                  </div>
                  {organisation.notes && (
                    <div className="col-span-2">
                      <span className="text-muted-foreground">Notes:</span>
                      <p>{organisation.notes}</p>
                    </div>
                  )}
                </div>

                {/* Summary */}
                <Separator />
                <div className="grid grid-cols-3 gap-4">
                  <Card>
                    <CardContent className="pt-4 text-center">
                      <div className="text-2xl font-bold">{totalReservations}</div>
                      <div className="text-xs text-muted-foreground">Total Reservations</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4 text-center">
                      <div className="text-2xl font-bold">{formatCurrency(totalInvoiced)}</div>
                      <div className="text-xs text-muted-foreground">Total Invoiced</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4 text-center">
                      <div className="text-2xl font-bold">{formatCurrency(totalOutstanding)}</div>
                      <div className="text-xs text-muted-foreground">Outstanding</div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="clients" className="flex-1 overflow-y-auto mt-4 space-y-4">
            {/* Link new client */}
            <div className="flex gap-2">
              <Select value={linkClientId} onValueChange={setLinkClientId}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Select client to link..." />
                </SelectTrigger>
                <SelectContent>
                  {availableClients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.first_name} {c.last_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={handleLinkClient} disabled={!linkClientId || linkClient.isPending} size="sm">
                <Link className="h-4 w-4 mr-1" /> Link
              </Button>
            </div>

            {/* Linked clients list */}
            <div className="space-y-2">
              {linkedClients.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No clients linked to this organisation
                </p>
              ) : (
                linkedClients.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between py-2 px-3 rounded-md bg-muted/50"
                  >
                    <div>
                      <span className="font-medium text-sm">
                        {c.first_name} {c.last_name}
                      </span>
                      <span className="text-xs text-muted-foreground ml-2">
                        {c.email || c.phone}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleUnlinkClient(c.id)}
                    >
                      <Unlink className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="history" className="flex-1 overflow-y-auto mt-4 space-y-6">
            {/* Billed to this organisation */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <Building2 className="h-4 w-4" />
                Billed to this organisation ({billedReservations.length})
              </h4>
              {billedReservations.length === 0 ? (
                <p className="text-xs text-muted-foreground pl-6">No reservations billed directly to this organisation</p>
              ) : (
                <div className="space-y-1">
                  {billedReservations.map(renderReservationRow)}
                </div>
              )}
            </div>

            <Separator />

            {/* Reservations by linked clients */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <Users className="h-4 w-4" />
                Reservations by linked clients ({linkedClientReservations.length})
              </h4>
              {linkedClientReservations.length === 0 ? (
                <p className="text-xs text-muted-foreground pl-6">No reservations from linked clients</p>
              ) : (
                <div className="space-y-1">
                  {linkedClientReservations.map(renderReservationRow)}
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
