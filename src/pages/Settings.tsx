import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams, useNavigate } from "react-router-dom";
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
import { TeamManagementTab } from "@/components/settings/TeamManagementTab";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "sonner";

export default function Settings() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const activeTab = searchParams.get("tab") || "general";

  const canViewTeam = hasPermission("team.view");

  // Redirect if user navigates to team tab without permission
  useEffect(() => {
    if (!permissionsLoading && activeTab === "team" && !canViewTeam) {
      setSearchParams({ tab: "general" }, { replace: true });
      toast.error("You don't have permission to manage the team.");
    }
  }, [activeTab, canViewTeam, permissionsLoading, setSearchParams]);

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
          <TabsTrigger value="admins">{t("settings.adminUsers")}</TabsTrigger>
          {canViewTeam && (
            <TabsTrigger value="team">Team</TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="general">
          <GeneralSettingsTab />
        </TabsContent>

        <TabsContent value="website">
          <WebsiteSettingsTab />
        </TabsContent>

        <TabsContent value="payments">
          <PaymentSettingsTab />
        </TabsContent>

        <TabsContent value="communication">
          <CommunicationSettingsTab />
        </TabsContent>

        <TabsContent value="maintenance">
          <MaintenanceSettingsTab />
        </TabsContent>

        <TabsContent value="contract">
          <ContractTemplateTab />
        </TabsContent>

        <TabsContent value="locations">
          <LocationsSettingsTab />
        </TabsContent>

        <TabsContent value="extras">
          <ExtrasSettingsTab />
        </TabsContent>

        <TabsContent value="categories">
          <CategoriesTab />
        </TabsContent>

        <TabsContent value="options">
          <ConfigOptionsTab />
        </TabsContent>

        <TabsContent value="seasons">
          <SeasonsTab />
        </TabsContent>

        <TabsContent value="admins">
          <AdminManagementTab />
        </TabsContent>

        {canViewTeam && (
          <TabsContent value="team">
            <TeamManagementTab />
          </TabsContent>
        )}
      </Tabs>
    </AppLayout>
  );
}
