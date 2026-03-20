import { useTranslation } from "react-i18next";
import { StatCard } from "@/components/ui/stat-card";
import { TrendingUp, TrendingDown, DollarSign, Car, Calendar, Users } from "lucide-react";
import { useCurrency } from "@/hooks/use-currency";
import { useDualCurrency } from "@/hooks/use-dual-currency";

interface DashboardFinancialSummaryProps {
  totalIncome: number;
  totalCosts: number;
  paidIncome: number;
  paidPercentage: number;
  availableVehicles: number;
  totalVehicles: number;
  activeReservations: number;
  totalReservations: number;
  totalClients: number;
  totalCouponDiscounts?: number;
  isLoading?: boolean;
}

export function DashboardFinancialSummary({
  totalIncome,
  totalCosts,
  paidIncome,
  paidPercentage,
  availableVehicles,
  totalVehicles,
  activeReservations,
  totalReservations,
  totalClients,
  totalCouponDiscounts,
  isLoading,
}: DashboardFinancialSummaryProps) {
  const { t } = useTranslation();
  const { format: formatCurrency } = useCurrency();
  const { showDual, formatDual } = useDualCurrency();

  const netProfit = totalIncome - totalCosts;

  const couponNote = totalCouponDiscounts && totalCouponDiscounts > 0
    ? ` · ${formatCurrency(totalCouponDiscounts)} in coupon discounts`
    : "";

  const incomeSubtitle =
    totalIncome > 0 && paidIncome < totalIncome
      ? `${formatCurrency(paidIncome)} ${t("invoices.totalPaid")} (${paidPercentage}%)${couponNote}`
      : `${t("invoices.totalPaid")}${couponNote}`;

  const costsSubtitle =
    totalCosts === 0
      ? t("dashboard.noCostsRecorded", "No costs recorded")
      : t("fleet.maintenance");

  return (
    <div className="grid gap-4 grid-cols-2 md:grid-cols-3 2xl:grid-cols-6">
      <StatCard
        title={t("dashboard.totalIncome")}
        value={isLoading ? "..." : formatCurrency(totalIncome)}
        secondaryValue={!isLoading && showDual ? formatDual(totalIncome) : undefined}
        subtitle={incomeSubtitle}
        icon={TrendingUp}
        className="bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800"
      />
      <StatCard
        title={t("dashboard.totalCosts")}
        value={isLoading ? "..." : formatCurrency(totalCosts)}
        secondaryValue={!isLoading && showDual ? formatDual(totalCosts) : undefined}
        subtitle={costsSubtitle}
        icon={TrendingDown}
        className="bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800"
      />
      <StatCard
        title={t("dashboard.netProfit")}
        value={isLoading ? "..." : formatCurrency(netProfit)}
        secondaryValue={!isLoading && showDual ? formatDual(netProfit) : undefined}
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
