import { ReactNode, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Car,
  Calendar,
  Users,
  Receipt,
  Menu,
  X,
  ChevronLeft,
  BarChart2,
  Globe,
  Tag,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTenant } from "@/contexts/TenantContext";
import { useBusinessSettings } from "@/hooks/use-settings";
import { DemoBanner } from "@/components/demo/DemoBanner";
import { DemoReadOnlyOverlay } from "@/components/demo/DemoReadOnlyOverlay";

interface NavItem {
  title: string;
  href: string;
  icon: React.ElementType;
}

interface DemoLayoutProps {
  children: ReactNode;
}

export function DemoLayout({ children }: DemoLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isMobile = useIsMobile();
  const { tenantName, tenantLogoUrl } = useTenant();
  const { data: settings = [] } = useBusinessSettings();

  const getSetting = (key: string, defaultValue: string = "") =>
    settings.find((s) => s.key === key)?.value || defaultValue;

  const businessName = tenantName || getSetting("business_name", "Island Wheels");
  const logoUrl = tenantLogoUrl || getSetting("website_logo_url");

  const basePath = "/demo/admin";

  const navItems: NavItem[] = [
    { title: "Dashboard", href: basePath, icon: LayoutDashboard },
    { title: "Fleet", href: `${basePath}/fleet`, icon: Car },
    { title: "Reservations", href: `${basePath}/reservations`, icon: Calendar },
    { title: "Clients", href: `${basePath}/clients`, icon: Users },
    { title: "Invoices", href: `${basePath}/invoices`, icon: Receipt },
    { title: "Coupons", href: `${basePath}/coupons`, icon: Tag },
    { title: "Analytics", href: `${basePath}/analytics`, icon: BarChart2 },
    { title: "Damage Reports", href: `${basePath}/damage-reports`, icon: AlertTriangle },
  ];

  const handleNavClick = (href: string) => {
    navigate(href);
    setMobileOpen(false);
  };

  // Demo banner height offset
  const bannerHeight = "44px";

  return (
    <div className="min-h-screen bg-background">
      <DemoBanner />
      <DemoReadOnlyOverlay />

      {/* Desktop Sidebar */}
      {!isMobile && (
        <aside
          className={cn(
            "fixed left-0 z-50 h-full bg-sidebar transition-all duration-300 ease-in-out",
            sidebarOpen ? "w-64" : "w-20"
          )}
          style={{ top: bannerHeight }}
        >
          <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
            <Link to={basePath} className="flex items-center gap-3">
              {logoUrl ? (
                <img src={logoUrl} alt={businessName} className="h-10 w-10 rounded-lg object-contain" />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sidebar-primary">
                  <Car className="h-5 w-5 text-sidebar-primary-foreground" />
                </div>
              )}
              {sidebarOpen && (
                <span className="text-lg font-bold text-sidebar-foreground">{businessName}</span>
              )}
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="text-sidebar-foreground hover:bg-sidebar-accent"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <ChevronLeft className={cn("h-5 w-5 transition-transform", !sidebarOpen && "rotate-180")} />
            </Button>
          </div>

          <nav className="flex flex-col gap-1 p-3">
            {navItems.map((item) => {
              const isActive =
                location.pathname === item.href ||
                (item.href !== basePath && location.pathname.startsWith(item.href + "/"));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-sidebar-primary text-sidebar-primary-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  {sidebarOpen && <span>{item.title}</span>}
                </Link>
              );
            })}

            <div className="my-2 border-t border-sidebar-border" />
            <Link
              to="/demo"
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
            >
              <ExternalLink className="h-5 w-5 shrink-0" />
              {sidebarOpen && <span>View Website</span>}
            </Link>
          </nav>
        </aside>
      )}

      {/* Mobile Drawer */}
      {isMobile && (
        <Drawer open={mobileOpen} onOpenChange={setMobileOpen}>
          <DrawerContent className="h-[85vh]">
            <DrawerHeader className="border-b">
              <div className="flex items-center justify-between">
                <DrawerTitle className="flex items-center gap-2">
                  {logoUrl ? (
                    <img src={logoUrl} alt={businessName} className="h-8 w-8 rounded-lg object-contain" />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary">
                      <Car className="h-4 w-4 text-sidebar-primary-foreground" />
                    </div>
                  )}
                  {businessName} Demo
                </DrawerTitle>
                <DrawerClose asChild>
                  <Button variant="ghost" size="icon"><X className="h-5 w-5" /></Button>
                </DrawerClose>
              </div>
            </DrawerHeader>
            <nav className="flex flex-col gap-1 p-4">
              {navItems.map((item) => {
                const isActive =
                  location.pathname === item.href ||
                  (item.href !== basePath && location.pathname.startsWith(item.href + "/"));
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    onClick={() => handleNavClick(item.href)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-4 py-3 text-base font-medium transition-colors text-left w-full",
                      isActive ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{item.title}</span>
                  </button>
                );
              })}
              <div className="my-2 border-t" />
              <button
                onClick={() => handleNavClick("/demo")}
                className="flex items-center gap-3 rounded-lg px-4 py-3 text-base font-medium transition-colors text-left w-full text-foreground hover:bg-muted"
              >
                <ExternalLink className="h-5 w-5 shrink-0" />
                <span>View Website</span>
              </button>
            </nav>
          </DrawerContent>
        </Drawer>
      )}

      {/* Main content */}
      <main
        className={cn(
          "min-h-screen transition-all duration-300",
          !isMobile && (sidebarOpen ? "lg:pl-64" : "lg:pl-20")
        )}
        style={{ paddingTop: bannerHeight }}
      >
        <header
          className="sticky z-30 flex h-14 md:h-16 items-center gap-4 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60"
          style={{ top: bannerHeight }}
        >
          <Button
            variant="ghost"
            size="icon"
            className={cn(!isMobile && "hidden")}
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          {isMobile && (
            <Link to={basePath} className="flex items-center gap-2">
              {logoUrl ? (
                <img src={logoUrl} alt={businessName} className="h-8 w-8 rounded-lg object-contain" />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary">
                  <Car className="h-4 w-4 text-sidebar-primary-foreground" />
                </div>
              )}
              <span className="text-base font-bold">{businessName}</span>
            </Link>
          )}
          <div className="flex-1" />
          <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded">Demo Mode</span>
        </header>
        <div className="p-3 md:p-4 lg:p-6">{children}</div>
      </main>
    </div>
  );
}
