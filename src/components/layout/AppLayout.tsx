import { ReactNode, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Car,
  Calendar,
  Users,
  Receipt,
  AlertTriangle,
  Menu,
  X,
  ChevronLeft,
  Settings,
  LogOut,
  Globe,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/hooks/use-auth";
import { useBusinessSettings } from "@/hooks/use-settings";

interface NavItem {
  titleKey: string;
  href: string;
  icon: React.ElementType;
  external?: boolean;
}

const navItems: NavItem[] = [
  { titleKey: "nav.dashboard", href: "/admin", icon: LayoutDashboard },
  { titleKey: "nav.fleet", href: "/admin/fleet", icon: Car },
  { titleKey: "nav.reservations", href: "/admin/reservations", icon: Calendar },
  { titleKey: "nav.clients", href: "/admin/clients", icon: Users },
  { titleKey: "nav.invoices", href: "/admin/invoices", icon: Receipt },
  { titleKey: "nav.damageReports", href: "/admin/damage-reports", icon: AlertTriangle },
  { titleKey: "nav.settings", href: "/admin/settings", icon: Settings },
  { titleKey: "nav.website", href: "/", icon: Globe, external: true },
];

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isMobile = useIsMobile();
  const { user, profile, signOut } = useAuth();
  const { data: settings = [] } = useBusinessSettings();

  const getSetting = (key: string, defaultValue: string = "") => 
    settings.find((s) => s.key === key)?.value || defaultValue;

  const businessName = getSetting("business_name", "Rental Admin");
  const logoUrl = getSetting("website_logo_url");

  const handleNavClick = (href: string) => {
    navigate(href);
    setMobileOpen(false);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/admin/auth");
  };

  const displayName = profile?.first_name || user?.email?.split("@")[0] || "User";
  const avatarUrl = profile?.avatar_url || "";
  const initials = displayName.substring(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop Sidebar */}
      {!isMobile && (
        <aside
          className={cn(
            "fixed left-0 top-0 z-50 h-full bg-sidebar transition-all duration-300 ease-in-out",
            sidebarOpen ? "w-64" : "w-20"
          )}
        >
          {/* Logo */}
          <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
            <Link to="/admin" className="flex items-center gap-3">
              {logoUrl ? (
                <img 
                  src={logoUrl} 
                  alt={businessName} 
                  className="h-10 w-10 rounded-lg object-contain"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sidebar-primary">
                  <Car className="h-5 w-5 text-sidebar-primary-foreground" />
                </div>
              )}
              {sidebarOpen && (
                <span className="text-lg font-bold text-sidebar-foreground">
                  {businessName}
                </span>
              )}
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="text-sidebar-foreground hover:bg-sidebar-accent"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <ChevronLeft
                className={cn(
                  "h-5 w-5 transition-transform",
                  !sidebarOpen && "rotate-180"
                )}
              />
            </Button>
          </div>

          {/* Navigation */}
          <nav className="flex flex-col gap-1 p-3">
            {navItems.map((item) => {
              const isActive = location.pathname === item.href;
              const Icon = item.icon;
              
              if (item.external) {
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    {sidebarOpen && <span>{t(item.titleKey)}</span>}
                  </a>
                );
              }
              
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
                  {sidebarOpen && <span>{t(item.titleKey)}</span>}
                </Link>
              );
            })}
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
                    <img 
                      src={logoUrl} 
                      alt={businessName} 
                      className="h-8 w-8 rounded-lg object-contain"
                    />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary">
                      <Car className="h-4 w-4 text-sidebar-primary-foreground" />
                    </div>
                  )}
                  {businessName} Admin
                </DrawerTitle>
                <DrawerClose asChild>
                  <Button variant="ghost" size="icon">
                    <X className="h-5 w-5" />
                  </Button>
                </DrawerClose>
              </div>
            </DrawerHeader>
            <nav className="flex flex-col gap-1 p-4">
              {navItems.map((item) => {
                const isActive = location.pathname === item.href;
                const Icon = item.icon;
                
                if (item.external) {
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-4 py-3 text-base font-medium transition-colors text-left w-full",
                        "text-foreground hover:bg-muted"
                      )}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <span>{t(item.titleKey)}</span>
                    </a>
                  );
                }
                
                return (
                  <button
                    key={item.href}
                    onClick={() => handleNavClick(item.href)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-4 py-3 text-base font-medium transition-colors text-left w-full",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground hover:bg-muted"
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{t(item.titleKey)}</span>
                  </button>
                );
              })}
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
      >
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-14 md:h-16 items-center gap-4 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <Button
            variant="ghost"
            size="icon"
            className={cn(!isMobile && "hidden")}
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          {isMobile && (
            <Link to="/admin" className="flex items-center gap-2">
              {logoUrl ? (
                <img 
                  src={logoUrl} 
                  alt={businessName} 
                  className="h-8 w-8 rounded-lg object-contain"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary">
                  <Car className="h-4 w-4 text-sidebar-primary-foreground" />
                </div>
              )}
              <span className="text-base font-bold">{businessName}</span>
            </Link>
          )}
          <div className="flex-1" />
          
          {/* User menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="flex items-center gap-2 px-2">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={avatarUrl} alt={displayName} />
                  <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                </Avatar>
                <span className="hidden md:inline text-sm font-medium">{displayName}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <div className="px-2 py-1.5">
                <p className="text-sm font-medium">{displayName}</p>
                <p className="text-xs text-muted-foreground">{user?.email}</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        {/* Page content */}
        <div className="p-3 md:p-4 lg:p-6">{children}</div>
      </main>
    </div>
  );
}
