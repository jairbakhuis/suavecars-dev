import { useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { DataTable } from "@/components/ui/data-table";
import { TableFilters, FilterConfig } from "@/components/ui/table-filters";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useOrganisations,
  useDeleteOrganisation,
  useOrganisationClientCounts,
  Organisation,
} from "@/hooks/use-organisations";
import { OrganisationDetailDialog } from "./OrganisationDetailDialog";
import { Edit, Trash2, Users, Mail } from "lucide-react";
import { toast } from "sonner";

export function OrganisationsTable() {
  const { t } = useTranslation();
  const { data: organisations = [], isLoading } = useOrganisations();
  const deleteOrganisation = useDeleteOrganisation();
  const { data: clientCounts } = useOrganisationClientCounts();

  const [selectedOrg, setSelectedOrg] = useState<Organisation | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [filteredOrgs, setFilteredOrgs] = useState<Organisation[]>([]);

  const handleFilteredChange = useCallback((data: Organisation[]) => {
    setFilteredOrgs(data);
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this organisation?")) return;
    try {
      await deleteOrganisation.mutateAsync(id);
      toast.success("Organisation deleted");
    } catch {
      toast.error("Failed to delete organisation");
    }
  };

  const orgFilters: FilterConfig[] = [
    {
      id: "search",
      label: t("common.search"),
      type: "search",
      placeholder: "Search organisations...",
      searchFields: ["name", "email", "industry", "tax_id", "phone"],
    },
  ];

  const columns = [
    {
      header: "Name",
      cell: (row: Organisation) => (
        <span className="font-medium">{row.name}</span>
      ),
      sortable: true,
      sortFn: (a: Organisation, b: Organisation) => a.name.localeCompare(b.name),
    },
    {
      header: "Industry",
      cell: (row: Organisation) => row.industry || "-",
      sortable: true,
    },
    {
      header: "Email",
      cell: (row: Organisation) => (
        <div className="flex items-center gap-1 text-sm">
          <Mail className="h-3 w-3 text-muted-foreground" />
          {row.email}
        </div>
      ),
      sortable: true,
    },
    {
      header: "Tax ID",
      cell: (row: Organisation) => row.tax_id || "-",
    },
    {
      header: "Linked Clients",
      cell: (row: Organisation) => (
        <div className="flex items-center gap-1">
          <Users className="h-3 w-3 text-muted-foreground" />
          {clientCounts?.get(row.id) || 0}
        </div>
      ),
    },
    {
      header: "Actions",
      cell: (row: Organisation) => (
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedOrg(row);
              setDetailsOpen(true);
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
    <>
      <div className="space-y-4">
        <TableFilters
          filters={orgFilters}
          data={organisations}
          onFilteredDataChange={handleFilteredChange}
        />
        <DataTable
          columns={columns}
          data={filteredOrgs}
          emptyMessage="No organisations found"
          isLoading={isLoading}
          onRowClick={(row) => {
            setSelectedOrg(row);
            setDetailsOpen(true);
          }}
        />
      </div>

      <OrganisationDetailDialog
        organisation={selectedOrg}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
    </>
  );
}
