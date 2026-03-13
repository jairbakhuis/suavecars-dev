import { Invoice } from "@/hooks/use-invoices";
import { exportQuickBooksCSV } from "./quickbooks-export";
import { exportQuickBooksBillsCSV } from "./quickbooks-bills-export";
import { exportZohoCSV } from "./zoho-export";
import { exportZohoBillsCSV } from "./zoho-bills-export";
import { VehicleMaintenance } from "@/hooks/use-maintenance";
import { VehicleRoadTax } from "@/hooks/use-vehicle-road-tax";
import { VehiclePeriodicInspection } from "@/hooks/use-vehicle-periodic-inspections";
import { VehicleInsurance } from "@/hooks/use-vehicle-insurance";

export interface ExportFormat {
  id: string;
  label: string;
  exportFn: (invoices: Invoice[], currencyCode: string, ratesIncludeTax?: boolean) => void;
}

export const EXPORT_FORMATS: ExportFormat[] = [
  {
    id: "quickbooks",
    label: "QuickBooks Online",
    exportFn: exportQuickBooksCSV,
  },
  {
    id: "zoho",
    label: "Zoho Books",
    exportFn: exportZohoCSV,
  },
];

export interface ExpenseExportData {
  maintenance: VehicleMaintenance[];
  roadTax: VehicleRoadTax[];
  periodicInspections: VehiclePeriodicInspection[];
  insurance: VehicleInsurance[];
}

export interface ExpenseExportFormat {
  id: string;
  label: string;
  exportFn: (data: ExpenseExportData, currencyCode: string) => void;
}

export const EXPENSE_EXPORT_FORMATS: ExpenseExportFormat[] = [
  {
    id: "quickbooks-bills",
    label: "QuickBooks Online (Bills)",
    exportFn: exportQuickBooksBillsCSV,
  },
  {
    id: "zoho-expenses",
    label: "Zoho Books (Expenses)",
    exportFn: exportZohoBillsCSV,
  },
];
