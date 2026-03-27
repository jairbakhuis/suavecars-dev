import { useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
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
import {
  useClients,
  useCreateClient,
  useDeleteClient,
  Client,
} from "@/hooks/use-clients";
import {
  useOrganisations,
  useCreateOrganisation,
  useLinkClientToOrg,
  Organisation,
} from "@/hooks/use-organisations";
import { ClientDetailsDialog } from "@/components/clients/ClientDetailsDialog";
import { OrganisationsTable } from "@/components/clients/OrganisationsTable";
import { OrganisationForm } from "@/components/clients/OrganisationForm";
import { WhatsAppDropdown } from "@/components/clients/WhatsAppDropdown";
import { useCustomerExceptionCounts } from "@/hooks/use-customer-exceptions";
import { Plus, Trash2, Edit, Phone, Mail, Tag, Users, Building2 } from "lucide-react";
import { toast } from "sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const Clients = () => {
  const { t } = useTranslation();
  const { data: clients = [], isLoading } = useClients();
  const createClient = useCreateClient();
  const deleteClient = useDeleteClient();
  const { data: exceptionCounts } = useCustomerExceptionCounts();
  const { data: organisations = [] } = useOrganisations();
  const createOrganisation = useCreateOrganisation();
  const linkClientToOrg = useLinkClientToOrg();

  // Pill filter: "clients" or "organisations"
  const [activeView, setActiveView] = useState<string>("clients");

  const clientFilters: FilterConfig[] = [
    {
      id: "search",
      label: t("common.search"),
      type: "search",
      placeholder: t("clients.searchClients"),
      searchFields: [
        "first_name",
        "last_name",
        "email",
        "phone",
        "city",
        "country",
        "driver_license_number",
      ],
    },
  ];

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogFormType, setDialogFormType] = useState<"client" | "organisation">("client");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [filteredClients, setFilteredClients] = useState<Client[]>([]);
  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([]);

  const handleFilteredClientsChange = useCallback((data: Client[]) => {
    setFilteredClients(data);
  }, []);

  const [form, setForm] = useState({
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

  const handleSubmitClient = async () => {
    if (!form.first_name || !form.last_name || !form.phone || !form.date_of_birth) {
      toast.error("First name, last name, phone and date of birth are required");
      return;
    }

    try {
      const newClient = await createClient.mutateAsync({
        ...form,
        email: form.email?.trim() || null,
        id_type: null,
        id_number: null,
        driver_license_expiry: form.driver_license_expiry || null,
        driver_license_image_url: null,
        date_of_birth: form.date_of_birth,
        communication_preference: "email",
      });

      // Link to selected organisations
      for (const orgId of selectedOrgIds) {
        try {
          await linkClientToOrg.mutateAsync({
            organisationId: orgId,
            clientId: newClient.id,
          });
        } catch (e) {
          console.warn("Failed to link org:", e);
        }
      }

      toast.success(t("messages.saveSuccess"));
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error(t("messages.saveFailed"));
    }
  };

  const handleSubmitOrganisation = async (data: any) => {
    try {
      await createOrganisation.mutateAsync(data);
      toast.success("Organisation created successfully");
      setDialogOpen(false);
      resetForm();
    } catch (error) {
      toast.error("Failed to create organisation");
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setSelectedOrgIds([]);
    setForm({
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
  };

  const openClientDetails = (client: Client) => {
    setSelectedClient(client);
    setDetailsOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("clients.deleteConfirm"))) return;
    try {
      await deleteClient.mutateAsync(id);
      toast.success(t("messages.deleteSuccess"));
    } catch (error) {
      toast.error(t("messages.deleteFailed"));
    }
  };

  const columns = [
    {
      header: t("common.name"),
      cell: (row: Client) => {
        const count = exceptionCounts?.get(row.id) || 0;
        return (
          <div className="flex items-center gap-2">
            <span className="font-medium">
              {row.first_name} {row.last_name}
            </span>
            {count > 0 && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full bg-primary/10 text-primary cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedClient(row);
                        setDetailsOpen(true);
                      }}
                    >
                      <Tag className="h-3 w-3" />
                      {count}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{count} special pricing exception(s)</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
        );
      },
      sortable: true,
      sortFn: (a: Client, b: Client) => {
        const aName = `${a.first_name} ${a.last_name}`;
        const bName = `${b.first_name} ${b.last_name}`;
        return aName.localeCompare(bName);
      },
    },
    {
      header: t("common.contact"),
      cell: (row: Client) => (
        <div className="space-y-1">
          <div className="flex items-center gap-1 text-sm">
            <Phone className="h-3 w-3 text-muted-foreground" />
            {row.phone}
          </div>
          {row.email && (
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <Mail className="h-3 w-3" />
              {row.email}
            </div>
          )}
        </div>
      ),
      sortable: true,
      sortFn: (a: Client, b: Client) => (a.phone || "").localeCompare(b.phone || ""),
    },
    {
      header: t("common.location"),
      cell: (row: Client) =>
        [row.city, row.country].filter(Boolean).join(", ") || "-",
      sortable: true,
      sortFn: (a: Client, b: Client) => {
        const aLoc = [a.city, a.country].filter(Boolean).join(", ");
        const bLoc = [b.city, b.country].filter(Boolean).join(", ");
        return aLoc.localeCompare(bLoc);
      },
    },
    {
      header: t("clients.licenseNumber"),
      accessorKey: "driver_license_number" as const,
      cell: (row: Client) => row.driver_license_number || "-",
      sortable: true,
    },
    {
      header: t("common.actions"),
      cell: (row: Client) => (
        <div className="flex gap-2">
          {row.phone && <WhatsAppDropdown client={row} />}
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              openClientDetails(row);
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
      sortable: false,
    },
  ];

  return (
    <AppLayout>
      <PageHeader title={t("clients.title")} description={t("clients.description")}>
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}
        >
          <DialogTrigger asChild>
            <Button onClick={() => {
              setDialogFormType(activeView === "organisations" ? "organisation" : "client");
            }}>
              <Plus className="mr-2 h-4 w-4" />
              Add New
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {dialogFormType === "organisation" ? "New Organisation" : t("clients.newClient")}
              </DialogTitle>
            </DialogHeader>

            {/* Pill toggle inside dialog */}
            <ToggleGroup
              type="single"
              value={dialogFormType}
              onValueChange={(val) => {
                if (val) setDialogFormType(val as "client" | "organisation");
              }}
              className="justify-start"
            >
              <ToggleGroupItem value="client" className="text-sm px-4">
                <Users className="h-4 w-4 mr-1" />
                Client
              </ToggleGroupItem>
              <ToggleGroupItem value="organisation" className="text-sm px-4">
                <Building2 className="h-4 w-4 mr-1" />
                Organisation
              </ToggleGroupItem>
            </ToggleGroup>

            {dialogFormType === "client" ? (
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t("clients.firstName")} *</Label>
                    <Input
                      value={form.first_name}
                      onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("clients.lastName")} *</Label>
                    <Input
                      value={form.last_name}
                      onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t("clients.phone")} *</Label>
                    <Input
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("clients.email")}</Label>
                    <Input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{t("clients.address")}</Label>
                  <Input
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t("clients.city")}</Label>
                    <Input
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("clients.country")}</Label>
                    <Input
                      value={form.country}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{t("clients.dateOfBirth", "Date of Birth")} *</Label>
                  <Input
                    type="date"
                    value={form.date_of_birth}
                    onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("clients.licenseNumber")}</Label>
                  <Input
                    value={form.driver_license_number}
                    onChange={(e) => setForm({ ...form, driver_license_number: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("clients.licenseExpiry", "Driver's License Expiry Date")}</Label>
                  <Input
                    type="date"
                    value={form.driver_license_expiry}
                    onChange={(e) => setForm({ ...form, driver_license_expiry: e.target.value })}
                  />
                </div>

                {/* Linked Organisation (optional multi-select) */}
                {organisations.length > 0 && (
                  <div className="space-y-2">
                    <Label>Linked Organisation(s)</Label>
                    <Select
                      value=""
                      onValueChange={(val) => {
                        if (!selectedOrgIds.includes(val)) {
                          setSelectedOrgIds([...selectedOrgIds, val]);
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select organisation..." />
                      </SelectTrigger>
                      <SelectContent>
                        {organisations
                          .filter((o) => !selectedOrgIds.includes(o.id))
                          .map((o) => (
                            <SelectItem key={o.id} value={o.id}>
                              {o.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    {selectedOrgIds.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {selectedOrgIds.map((orgId) => {
                          const org = organisations.find((o) => o.id === orgId);
                          return (
                            <span
                              key={orgId}
                              className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-primary/10 text-primary cursor-pointer"
                              onClick={() => setSelectedOrgIds(selectedOrgIds.filter((id) => id !== orgId))}
                            >
                              <Building2 className="h-3 w-3" />
                              {org?.name || orgId}
                              ×
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label>{t("common.notes")}</Label>
                  <Textarea
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>
                <Button onClick={handleSubmitClient} disabled={createClient.isPending}>
                  {t("clients.addClient")}
                </Button>
              </div>
            ) : (
              <OrganisationForm
                onSubmit={handleSubmitOrganisation}
                isLoading={createOrganisation.isPending}
                submitLabel="Add Organisation"
              />
            )}
          </DialogContent>
        </Dialog>
      </PageHeader>

      {/* Pill filter toggle */}
      <div className="mb-4">
        <ToggleGroup
          type="single"
          value={activeView}
          onValueChange={(val) => {
            if (val) setActiveView(val);
          }}
        >
          <ToggleGroupItem value="clients" className="px-4 text-sm">
            <Users className="h-4 w-4 mr-1" />
            Clients
          </ToggleGroupItem>
          <ToggleGroupItem value="organisations" className="px-4 text-sm">
            <Building2 className="h-4 w-4 mr-1" />
            Organisations
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {activeView === "clients" ? (
        <div className="space-y-4">
          <TableFilters
            filters={clientFilters}
            data={clients}
            onFilteredDataChange={handleFilteredClientsChange}
          />
          <DataTable
            columns={columns}
            data={filteredClients}
            emptyMessage={t("clients.noMatchingClients")}
            isLoading={isLoading}
            onRowClick={(row) => openClientDetails(row)}
          />
        </div>
      ) : (
        <OrganisationsTable />
      )}

      <ClientDetailsDialog
        client={selectedClient}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
    </AppLayout>
  );
};

export default Clients;
