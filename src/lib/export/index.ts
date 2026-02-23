import { Invoice } from "@/hooks/use-invoices";
import { exportQuickBooksCSV } from "./quickbooks-export";

export interface ExportFormat {
  id: string;
  label: string;
  exportFn: (invoices: Invoice[], currencyCode: string) => void;
}

export const EXPORT_FORMATS: ExportFormat[] = [
  {
    id: "quickbooks",
    label: "QuickBooks Online",
    exportFn: exportQuickBooksCSV,
  },
  // Future: { id: "zoho", label: "Zoho Books", exportFn: exportZohoCSV },
];
