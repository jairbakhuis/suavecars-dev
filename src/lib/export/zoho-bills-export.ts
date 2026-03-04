import { format } from "date-fns";
import { generateCsvString, downloadCsv } from "./csv-utils";
import { VehicleMaintenance } from "@/hooks/use-maintenance";
import { VehicleRoadTax } from "@/hooks/use-vehicle-road-tax";
import { VehiclePeriodicInspection } from "@/hooks/use-vehicle-periodic-inspections";
import { VehicleInsurance } from "@/hooks/use-vehicle-insurance";

const ZOHO_EXPENSE_HEADERS = [
  "Entry Number",
  "Expense Date",
  "Expense Account",
  "Paid Through",
  "Vendor",
  "Expense Description",
  "Currency Code",
  "Exchange Rate",
  "Expense Amount",
  "Tax Name",
  "Tax Percentage",
  "Is Inclusive Tax",
  "Is Billable",
  "Customer Name",
  "Reference#",
  "Mileage Type",
];

function formatDate(dateStr: string): string {
  return format(new Date(dateStr), "yyyy-MM-dd");
}

function getVehicleMemo(vehicles?: { license_plate: string; car_models?: { brand: string; model: string } | null }): string {
  if (!vehicles) return "";
  const parts = [vehicles.license_plate];
  if (vehicles.car_models) {
    parts.push(`${vehicles.car_models.brand} ${vehicles.car_models.model}`);
  }
  return parts.join(" - ");
}

interface ExpenseData {
  maintenance: VehicleMaintenance[];
  roadTax: VehicleRoadTax[];
  periodicInspections: VehiclePeriodicInspection[];
  insurance: VehicleInsurance[];
}

export function exportZohoBillsCSV(data: ExpenseData, currencyCode: string): void {
  let entryNo = 1;
  const rows: string[][] = [];

  // Maintenance records
  data.maintenance.forEach((m) => {
    rows.push([
      String(entryNo++),
      formatDate(m.service_date),
      "Vehicle Maintenance",
      "Petty Cash",
      m.service_provider || "Unknown",
      `${m.description} - ${getVehicleMemo(m.vehicles as any)}`,
      currencyCode,
      "1",
      m.cost.toFixed(2),
      "", // Tax Name
      "", // Tax Percentage
      "false",
      "false",
      "", // Customer Name
      "", // Reference
      "NonMileage",
    ]);
  });

  // Road Tax records
  data.roadTax.forEach((rt) => {
    rows.push([
      String(entryNo++),
      formatDate(rt.payment_date),
      "Road Tax",
      "Petty Cash",
      "Belastingdienst",
      `Road tax ${rt.period_type.replace("_", " ")} (${formatDate(rt.period_start)} - ${formatDate(rt.period_end)}) - ${getVehicleMemo(rt.vehicles as any)}`,
      currencyCode,
      "1",
      rt.amount.toFixed(2),
      "",
      "",
      "false",
      "false",
      "",
      "",
      "NonMileage",
    ]);
  });

  // Periodic Inspections (APK)
  data.periodicInspections.forEach((pi) => {
    rows.push([
      String(entryNo++),
      formatDate(pi.inspection_date),
      "Vehicle Inspection",
      "Petty Cash",
      pi.inspection_station || "Belastingdienst",
      `Periodic inspection - Result: ${pi.result} - ${getVehicleMemo(pi.vehicles as any)}`,
      currencyCode,
      "1",
      pi.cost.toFixed(2),
      "",
      "",
      "false",
      "false",
      "",
      "",
      "NonMileage",
    ]);
  });

  // Insurance records
  data.insurance.forEach((ins) => {
    rows.push([
      String(entryNo++),
      formatDate(ins.start_date),
      "Vehicle Insurance",
      "Petty Cash",
      ins.provider,
      `${ins.coverage_type || "Insurance"} - Policy: ${ins.policy_number} - ${getVehicleMemo(ins.vehicles as any)}`,
      currencyCode,
      "1",
      ins.premium_amount.toFixed(2),
      "",
      "",
      "false",
      "false",
      "",
      "",
      "NonMileage",
    ]);
  });

  const csv = generateCsvString(ZOHO_EXPENSE_HEADERS, rows);
  const dateStr = format(new Date(), "yyyy-MM-dd");
  downloadCsv(csv, `expenses-zoho-${dateStr}.csv`);
}
