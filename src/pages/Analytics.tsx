import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AnalyticsProvider } from "@/contexts/AnalyticsContext";
import { AnalyticsControls } from "@/components/analytics/AnalyticsControls";
import { OverviewTab } from "@/components/analytics/OverviewTab";
import { RevenueTab } from "@/components/analytics/RevenueTab";
import { FleetTab } from "@/components/analytics/FleetTab";
import { CustomersTab } from "@/components/analytics/CustomersTab";
import { BookingsTab } from "@/components/analytics/BookingsTab";
import { ExtrasTab } from "@/components/analytics/ExtrasTab";
import { CouponsTab } from "@/components/analytics/CouponsTab";
import { TaxTab } from "@/components/analytics/TaxTab";
import { MileageTab } from "@/components/analytics/MileageTab";
import { GeographyTab } from "@/components/analytics/GeographyTab";
import { FleetEconomicsTab } from "@/components/analytics/FleetEconomicsTab";
import { AnalyticsPaywall } from "@/components/analytics/AnalyticsPaywall";
import { useTenant } from "@/contexts/TenantContext";

export default function Analytics() {
  const { analyticsEnabled } = useTenant();

  return (
    <AppLayout>
      <div className="p-4 sm:p-6 space-y-4">
        <PageHeader title="Analytics" description="Insights into your rental business performance" />

        {analyticsEnabled ? (
          <AnalyticsProvider>
            <AnalyticsControls />

            <Tabs defaultValue="overview" className="mt-4">
              <TabsList className="flex-wrap h-auto gap-1">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="revenue">Revenue</TabsTrigger>
                <TabsTrigger value="fleet">Fleet</TabsTrigger>
                <TabsTrigger value="fleet-economics">💰 Fleet Economics</TabsTrigger>
                <TabsTrigger value="customers">Customers</TabsTrigger>
                <TabsTrigger value="bookings">Bookings</TabsTrigger>
                <TabsTrigger value="extras">Extras & Add-ons</TabsTrigger>
                <TabsTrigger value="coupons">Coupons</TabsTrigger>
                <TabsTrigger value="mileage">Mileage</TabsTrigger>
                <TabsTrigger value="geography">Geography</TabsTrigger>
                <TabsTrigger value="tax">Tax</TabsTrigger>
              </TabsList>

              <div className="mt-6">
                <TabsContent value="overview"><OverviewTab /></TabsContent>
                <TabsContent value="revenue"><RevenueTab /></TabsContent>
                <TabsContent value="fleet"><FleetTab /></TabsContent>
                <TabsContent value="fleet-economics"><FleetEconomicsTab /></TabsContent>
                <TabsContent value="customers"><CustomersTab /></TabsContent>
                <TabsContent value="bookings"><BookingsTab /></TabsContent>
                <TabsContent value="extras"><ExtrasTab /></TabsContent>
                <TabsContent value="coupons"><CouponsTab /></TabsContent>
                <TabsContent value="mileage"><MileageTab /></TabsContent>
                <TabsContent value="geography"><GeographyTab /></TabsContent>
                <TabsContent value="tax"><TaxTab /></TabsContent>
              </div>
            </Tabs>
          </AnalyticsProvider>
        ) : (
          <AnalyticsPaywall />
        )}
      </div>
    </AppLayout>
  );
}