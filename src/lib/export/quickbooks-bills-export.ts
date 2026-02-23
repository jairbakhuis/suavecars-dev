import { format } from "date-fns";
import { generateCsvString, downloadCsv } from "./csv-utils";
import { VehicleMaintenance } from "@/hooks/use-maintenance";
import { VehicleRoadTax } from "@/hooks/use-vehicle-road-tax";
import { VehiclePeriodicInspection } from "@/hooks/use-vehicle-periodic-inspections";
import { VehicleInsurance } from "@/hooks/use-vehicle-insurance";

const QUICKBOOKS_BILL_HEADERS = [
  "*BillNo",
  "*Supplier",
  "*BillDate",
  "*DueDate",
  "Terms",
  "Location",
  "Memo",
  "*Account",
  "LineDescription",
  "*LineAmount",
  "Currency",
];

function formatDate(dateStr: string): string {
  return format(new Date(dateStr), "dd/MM/yyyy");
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

export function exportQuickBooksBillsCSV(data: ExpenseData, currencyCode: string): void {
  let billNo = 1;
  const rows: string[][] = [];

  // Maintenance records
  data.maintenance.forEach((m) => {
    rows.push([
      String(billNo++),
      m.service_provider || "Unknown",
      formatDate(m.service_date),
      formatDate(m.service_date),
      "",
      "",
      getVehicleMemo(m.vehicles as any),
      "Vehicle Maintenance",
      m.description,
      m.cost.toFixed(2),
      currencyCode,
    ]);
  });

  // Road Tax records — supplier is always "Belastingdienst"
  data.roadTax.forEach((rt) => {
    rows.push([
      String(billNo++),
      "Belastingdienst",
      formatDate(rt.payment_date),
      formatDate(rt.payment_date),
      "",
      "",
      getVehicleMemo(rt.vehicles as any),
      "Road Tax",
      `Road tax ${rt.period_type.replace("_", " ")} (${formatDate(rt.period_start)} - ${formatDate(rt.period_end)})`,
      rt.amount.toFixed(2),
      currencyCode,
    ]);
  });

  // Periodic Inspections (APK) — supplier is inspection_station
  data.periodicInspections.forEach((pi) => {
    rows.push([
      String(billNo++),
      pi.inspection_station || "Unknown",
      formatDate(pi.inspection_date),
      formatDate(pi.inspection_date),
      "",
      "",
      getVehicleMemo(pi.vehicles as any),
      "Vehicle Inspection",
      `Periodic inspection - Result: ${pi.result}`,
      pi.cost.toFixed(2),
      currencyCode,
    ]);
  });

  // Insurance records — supplier is provider
  data.insurance.forEach((ins) => {
    rows.push([
      String(billNo++),
      ins.provider,
      formatDate(ins.start_date),
      formatDate(ins.start_date),
      "",
      "",
      getVehicleMemo(ins.vehicles as any),
      "Vehicle Insurance",
      `${ins.coverage_type || "Insurance"} - Policy: ${ins.policy_number}`,
      ins.premium_amount.toFixed(2),
      currencyCode,
    ]);
  });

  const csv = generateCsvString(QUICKBOOKS_BILL_HEADERS, rows);
  const dateStr = format(new Date(), "yyyy-MM-dd");
  downloadCsv(csv, `expenses-quickbooks-${dateStr}.csv`);
}
