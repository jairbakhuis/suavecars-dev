import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GeneralSettingsTab } from "@/components/settings/GeneralSettingsTab";
import { CategoriesTab } from "@/components/settings/CategoriesTab";
import { ConfigOptionsTab } from "@/components/settings/ConfigOptionsTab";
import { SeasonsTab } from "@/components/settings/SeasonsTab";
import { LocationsSettingsTab } from "@/components/settings/LocationsSettingsTab";
import { ExtrasSettingsTab } from "@/components/settings/ExtrasSettingsTab";
import { ContractTemplateTab } from "@/components/settings/ContractTemplateTab";
import { MaintenanceSettingsTab } from "@/components/settings/MaintenanceSettingsTab";
import { AdminManagementTab } from "@/components/settings/AdminManagementTab";
import { WebsiteSettingsTab } from "@/components/settings/WebsiteSettingsTab";
import { CommunicationSettingsTab } from "@/components/settings/CommunicationSettingsTab";
import { PaymentSettingsTab } from "@/components/settings/PaymentSettingsTab";
import { IntegrationsSettingsTab } from "@/components/settings/IntegrationsSettingsTab";
import { IntegrationsPaywall } from "@/components/settings/IntegrationsPaywall";
import { useTenant } from "@/contexts/TenantContext";

export default function Settings() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "general";
  const { integrationsEnabled } = useTenant();

  const handleTabChange = (value: string) => {
    setSearchParams({ tab: value }, { replace: true });
  };

  return (
    <AppLayout>
      <PageHeader
        title={t("settings.title")}
        description={t("settings.description")}
      />

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <TabsList className="flex-wrap h-auto gap-1">
          <TabsTrigger value="general">{t("settings.general")}</TabsTrigger>
          <TabsTrigger value="website">{t("settings.website", "Website")}</TabsTrigger>
          <TabsTrigger value="payments">{t("settings.payments", "Payments")}</TabsTrigger>
          <TabsTrigger value="communication">{t("settings.communication", "Communication")}</TabsTrigger>
          <TabsTrigger value="maintenance">{t("settings.maintenance")}</TabsTrigger>
          <TabsTrigger value="contract">{t("settings.contractTemplate")}</TabsTrigger>
          <TabsTrigger value="locations">{t("settings.locations")}</TabsTrigger>
          <TabsTrigger value="extras">{t("settings.extras")}</TabsTrigger>
          <TabsTrigger value="categories">{t("settings.categories")}</TabsTrigger>
          <TabsTrigger value="options">{t("settings.configOptions")}</TabsTrigger>
          <TabsTrigger value="seasons">{t("settings.seasons")}</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
        </TabsList>

        <TabsContent value="general"><GeneralSettingsTab /></TabsContent>
        <TabsContent value="website"><WebsiteSettingsTab /></TabsContent>
        <TabsContent value="payments"><PaymentSettingsTab /></TabsContent>
        <TabsContent value="communication"><CommunicationSettingsTab /></TabsContent>
        <TabsContent value="maintenance"><MaintenanceSettingsTab /></TabsContent>
        <TabsContent value="contract"><ContractTemplateTab /></TabsContent>
        <TabsContent value="locations"><LocationsSettingsTab /></TabsContent>
        <TabsContent value="extras"><ExtrasSettingsTab /></TabsContent>
        <TabsContent value="categories"><CategoriesTab /></TabsContent>
        <TabsContent value="options"><ConfigOptionsTab /></TabsContent>
        <TabsContent value="seasons"><SeasonsTab /></TabsContent>
        <TabsContent value="users"><AdminManagementTab /></TabsContent>
        <TabsContent value="integrations">
          {integrationsEnabled ? <IntegrationsSettingsTab /> : <IntegrationsPaywall />}
        </TabsContent>
      </Tabs>
    </AppLayout>
  );
}
