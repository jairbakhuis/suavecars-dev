import { useTranslation } from "react-i18next";
import { StatCard } from "@/components/ui/stat-card";
import { TrendingUp, TrendingDown, DollarSign, Car, Calendar, Users } from "lucide-react";
import { useCurrency } from "@/hooks/use-currency";

interface DashboardFinancialSummaryProps {
  totalIncome: number;
  totalCosts: number;
  availableVehicles: number;
  totalVehicles: number;
  activeReservations: number;
  totalReservations: number;
  totalClients: number;
  isLoading?: boolean;
}

export function DashboardFinancialSummary({
  totalIncome,
  totalCosts,
  availableVehicles,
  totalVehicles,
  activeReservations,
  totalReservations,
  totalClients,
  isLoading,
}: DashboardFinancialSummaryProps) {
  const { t } = useTranslation();
  const { format: formatCurrency } = useCurrency();

  const netProfit = totalIncome - totalCosts;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
      <StatCard
        title={t("dashboard.totalIncome")}
        value={isLoading ? "..." : formatCurrency(totalIncome)}
        subtitle={t("invoices.totalPaid")}
        icon={TrendingUp}
        className="bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800"
      />
      <StatCard
        title={t("dashboard.totalCosts")}
        value={isLoading ? "..." : formatCurrency(totalCosts)}
        subtitle={t("fleet.maintenance")}
        icon={TrendingDown}
        className="bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800"
      />
      <StatCard
        title={t("dashboard.netProfit")}
        value={isLoading ? "..." : formatCurrency(netProfit)}
        subtitle={netProfit >= 0 ? t("dashboard.profit") : t("dashboard.loss")}
        icon={DollarSign}
        className={
          netProfit >= 0
            ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"
            : "bg-orange-50 dark:bg-orange-950/20 border-orange-200 dark:border-orange-800"
        }
      />
      <StatCard
        title={t("dashboard.availableVehicles")}
        value={isLoading ? "..." : availableVehicles}
        subtitle={`${totalVehicles} ${t("fleet.vehicles").toLowerCase()}`}
        icon={Car}
      />
      <StatCard
        title={t("dashboard.activeRentals")}
        value={isLoading ? "..." : activeReservations}
        subtitle={`${totalReservations} ${t("reservations.title").toLowerCase()}`}
        icon={Calendar}
      />
      <StatCard
        title={t("clients.title")}
        value={isLoading ? "..." : totalClients}
        icon={Users}
      />
    </div>
  );
}
