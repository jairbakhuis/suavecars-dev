import { ReactNode, useState, useRef, useEffect } from "react";
import { OnboardingGuide } from "@/components/onboarding/OnboardingGuide";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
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
  ShieldAlert,
  ArrowLeft,
  Ban,
  Headset,
  Send,
  X as XIcon,
  Loader2,
  Tag,
  BarChart2,
  CreditCard,
  Landmark,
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
import { useTenant } from "@/contexts/TenantContext";
import { TenantSwitcher } from "./TenantSwitcher";
import { useAdminBasePath, usePublicSiteUrl } from "@/hooks/use-base-path";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ChangelogDialog } from "@/components/changelog/ChangelogDialog";
import { CURRENT_VERSION, hasUnseenChangelog, markChangelogSeen } from "@/lib/changelog";
import { Info } from "lucide-react";

interface NavItem {
  titleKey: string;
  href: string;
  icon: React.ElementType;
  external?: boolean;
}

function SupportWidget({ userEmail }: { userEmail?: string }) {
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const handleSubmit = async () => {
    if (!subject.trim() || !message.trim()) {
      toast.error("Please fill in both subject and message");
      return;
    }
    setSending(true);
    try {
      const { error } = await supabase.functions.invoke("send-support-email", {
        body: { subject: subject.trim(), message: message.trim(), userEmail },
      });
      if (error) throw error;
      toast.success("Your message has been sent! We'll get back to you soon.");
      setSubject("");
      setMessage("");
      setOpen(false);
    } catch {
      toast.error("Failed to send message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className="fixed bottom-6 right-6 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 transition-colors"
          aria-label="Support"
          title="Need help? Send us a message"
        >
          <Headset className="h-5 w-5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="w-80 p-4"
        sideOffset={12}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-sm">Contact Support</h4>
          </div>
          <Input
            placeholder="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={100}
          />
          <Textarea
            placeholder="Describe your issue..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            maxLength={1000}
          />
          <Button
            onClick={handleSubmit}
            disabled={sending || !subject.trim() || !message.trim()}
            className="w-full"
            size="sm"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Send className="h-4 w-4 mr-2" />
            )}
            {sending ? "Sending..." : "Send Message"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [godModeBannerDismissed, setGodModeBannerDismissed] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [showChangelogBadge, setShowChangelogBadge] = useState(false);
  const [activationLoading, setActivationLoading] = useState(false);
  const [manualPaymentLoading, setManualPaymentLoading] = useState(false);

  useEffect(() => {
    setShowChangelogBadge(hasUnseenChangelog());
  }, []);

  // Handle activation success redirect
  useEffect(() => {
    if (searchParams.get("payment") === "activation_success") {
      toast.success("Payment received! Your account is now active.");
      searchParams.delete("payment");
      setSearchParams(searchParams, { replace: true });
    }
  }, []);

  const isMobile = useIsMobile();
  const { user, profile, signOut, isSuperAdmin } = useAuth();
  const { data: settings = [] } = useBusinessSettings();
  const { tenantId, tenantSlug, tenantName, tenantLogoUrl, subscriptionStatus } = useTenant();

  const getSetting = (key: string, defaultValue: string = "") => 
    settings.find((s) => s.key === key)?.value || defaultValue;

  const businessName = tenantName || getSetting("business_name", "Rental Admin");
  const logoUrl = tenantLogoUrl || getSetting("website_logo_url");

  // Build nav items with tenant-scoped paths
  const basePath = useAdminBasePath();
  const publicPath = usePublicSiteUrl();

  // Determine "View Website" URL based on website mode
  const websiteMode = getSetting("website_mode");
  const externalWebsiteUrl = getSetting("external_website_url");
  const viewWebsiteHref = websiteMode === "external" && externalWebsiteUrl ? externalWebsiteUrl : publicPath;

  const handlePayNow = async () => {
    if (!tenantId) return;
    setActivationLoading(true);
    try {
      const successUrl = `${window.location.origin}${basePath}?payment=activation_success`;
      const cancelUrl = `${window.location.origin}${basePath}`;
      const { data, error } = await supabase.functions.invoke("activate-tenant-checkout", {
        body: { tenant_id: tenantId, success_url: successUrl, cancel_url: cancelUrl },
      });
      if (error) throw error;
      if (data?.url) {
        window.location.href = data.url;
      }
    } catch (err: any) {
      toast.error("Failed to create payment session. Please try again.");
      console.error(err);
    } finally {
      setActivationLoading(false);
    }
  };

  const handleManualPayment = async () => {
    if (!tenantId) return;
    setManualPaymentLoading(true);
    try {
      const { error } = await supabase.functions.invoke("notify-manual-payment", {
        body: { tenant_id: tenantId },
      });
      if (error) throw error;
      toast.success("We've been notified of your payment. Your account will be activated shortly.");
    } catch (err: any) {
      toast.error("Failed to send notification. Please contact support@suavecars.com.");
      console.error(err);
    } finally {
      setManualPaymentLoading(false);
    }
  };

  // Trial expired tenants are now set to "suspended" which fully blocks access above
  // No separate trial_expired banner needed anymore

  const displayName = profile?.first_name || user?.email?.split("@")[0] || "User";
  const avatarUrl = profile?.avatar_url || "";
  const initials = displayName.substring(0, 2).toUpperCase();

  const showGodModeBanner = isSuperAdmin && !godModeBannerDismissed;

  const navItems: NavItem[] = [
    { titleKey: "nav.dashboard", href: basePath, icon: LayoutDashboard },
    { titleKey: "nav.fleet", href: `${basePath}/fleet`, icon: Car },
    { titleKey: "nav.reservations", href: `${basePath}/reservations`, icon: Calendar },
    { titleKey: "nav.clients", href: `${basePath}/clients`, icon: Users },
    { titleKey: "nav.invoices", href: `${basePath}/invoices`, icon: Receipt },
    { titleKey: "Coupons", href: `${basePath}/coupons`, icon: Tag },
    { titleKey: "Analytics", href: `${basePath}/analytics`, icon: BarChart2 },
    { titleKey: "nav.damageReports", href: `${basePath}/damage-reports`, icon: AlertTriangle },
    { titleKey: "nav.settings", href: `${basePath}/settings`, icon: Settings },
    { titleKey: "nav.website", href: viewWebsiteHref, icon: Globe, external: true },
  ];

  const handleNavClick = (href: string) => {
    navigate(href);
    setMobileOpen(false);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  // Block suspended tenants from accessing the admin panel (super admins bypass this)
  if (!isSuperAdmin && subscriptionStatus === "suspended") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="flex justify-center">
            <div className="rounded-full bg-destructive/10 p-5">
              <Ban className="h-12 w-12 text-destructive" />
            </div>
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-foreground">Account Suspended</h1>
            <p className="text-muted-foreground">
              Your account has been suspended. Please contact{" "}
              <a href="mailto:support@suavecars.com" className="text-primary underline underline-offset-2">
                support@suavecars.com
              </a>{" "}
              to resolve any outstanding issues and restore access.
            </p>
          </div>
          <button
            onClick={signOut}
            className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const showTrialBanner = isTrialExpired;
  const topBannerCount = (showGodModeBanner ? 1 : 0) + (showTrialBanner ? 1 : 0);
  const topBannerOffset = topBannerCount > 0 ? `${topBannerCount * 40}px` : undefined;

  return (
    <div className="min-h-screen bg-background">
      {/* Trial Expired Banner */}
      {showTrialBanner && (
        <div className={cn(
          "fixed left-0 right-0 z-[99] flex flex-wrap items-center justify-center gap-3 bg-amber-500 px-4 py-2 text-white shadow-md",
          showGodModeBanner ? "top-10" : "top-0"
        )}>
          <div className="flex items-center gap-2 text-sm font-medium text-center">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Your free trial has ended. Existing reservations can be managed but new bookings are disabled.</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handlePayNow}
              disabled={activationLoading}
              className="bg-white text-amber-700 hover:bg-white/90 h-7 text-xs font-semibold"
            >
              {activationLoading ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <CreditCard className="h-3 w-3 mr-1" />}
              Pay Now
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleManualPayment}
              disabled={manualPaymentLoading}
              className="border-white/40 text-white hover:bg-white/10 h-7 text-xs font-semibold"
            >
              {manualPaymentLoading ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Landmark className="h-3 w-3 mr-1" />}
              Paid via Bank
            </Button>
          </div>
        </div>
      )}
      {/* God Mode Banner */}
      {showGodModeBanner && (
        <div className="fixed top-0 left-0 right-0 z-[100] flex items-center justify-between gap-3 bg-warning px-4 py-2 text-warning-foreground shadow-md">
          <div className="flex items-center gap-2 text-sm font-medium">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>You are viewing this tenant as <strong>Platform Admin</strong> (God Mode)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate("/admin")}
              className="flex items-center gap-1 rounded bg-warning-foreground/10 px-3 py-1 text-xs font-semibold hover:bg-warning-foreground/20 transition-colors"
            >
              <ArrowLeft className="h-3 w-3" />
              Back to Platform
            </button>
            <button
              onClick={() => setGodModeBannerDismissed(true)}
              className="rounded p-1 hover:bg-warning-foreground/10 transition-colors"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
      {/* Desktop Sidebar */}
      {!isMobile && (
        <aside
          aria-label={t("nav.mainNavigation", "Main navigation")}
          className={cn(
            "fixed left-0 top-0 z-50 h-full bg-sidebar transition-all duration-300 ease-in-out",
            sidebarOpen ? "w-64" : "w-20"
          )}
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
            <Button variant="ghost" size="icon" className="text-sidebar-foreground hover:bg-sidebar-accent" onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label={sidebarOpen ? t("nav.collapseSidebar", "Collapse sidebar") : t("nav.expandSidebar", "Expand sidebar")}>
              <ChevronLeft className={cn("h-5 w-5 transition-transform", !sidebarOpen && "rotate-180")} />
            </Button>
          </div>

          <nav aria-label={t("nav.adminMenu", "Admin menu")} className="flex flex-col gap-1 p-3">
            {navItems.map((item) => {
              const isActive = location.pathname === item.href || (item.href !== basePath && location.pathname.startsWith(item.href + '/'));
              const Icon = item.icon;
              if (item.external) {
                return (
                  <a key={item.href} href={item.href} target="_blank" rel="noopener noreferrer"
                    className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors", "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")}>
                    <Icon className="h-5 w-5 shrink-0" />
                    {sidebarOpen && <span>{t(item.titleKey)}</span>}
                  </a>
                );
              }
              return (
                <Link key={item.href} to={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive ? "bg-sidebar-primary text-sidebar-primary-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")}>
                  <Icon className="h-5 w-5 shrink-0" />
                  {sidebarOpen && <span>{t(item.titleKey)}</span>}
                </Link>
              );
            })}
          </nav>

          {/* Version button at bottom */}
          <div className="absolute bottom-0 left-0 right-0 border-t border-sidebar-border p-3">
            <button
              onClick={() => { setChangelogOpen(true); setShowChangelogBadge(false); }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
            >
              <Info className="h-4 w-4 shrink-0" />
              {sidebarOpen && (
                <span className="flex items-center gap-2">
                  v{CURRENT_VERSION}
                  {showChangelogBadge && (
                    <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
                  )}
                </span>
              )}
              {!sidebarOpen && showChangelogBadge && (
                <span className="absolute top-1 right-1 flex h-2 w-2 rounded-full bg-primary animate-pulse" />
              )}
            </button>
          </div>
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
                  {businessName} Admin
                </DrawerTitle>
                <DrawerClose asChild>
                  <Button variant="ghost" size="icon"><X className="h-5 w-5" /></Button>
                </DrawerClose>
              </div>
            </DrawerHeader>
            <nav aria-label={t("nav.mobileMenu", "Mobile menu")} className="flex flex-col gap-1 p-4">
              {navItems.map((item) => {
                const isActive = location.pathname === item.href || (item.href !== basePath && location.pathname.startsWith(item.href + '/'));
                const Icon = item.icon;
                if (item.external) {
                  return (
                    <a key={item.href} href={item.href} target="_blank" rel="noopener noreferrer"
                      onClick={() => setMobileOpen(false)}
                      className={cn("flex items-center gap-3 rounded-lg px-4 py-3 text-base font-medium transition-colors text-left w-full", "text-foreground hover:bg-muted")}>
                      <Icon className="h-5 w-5 shrink-0" /><span>{t(item.titleKey)}</span>
                    </a>
                  );
                }
                return (
                  <button key={item.href} onClick={() => handleNavClick(item.href)}
                    className={cn("flex items-center gap-3 rounded-lg px-4 py-3 text-base font-medium transition-colors text-left w-full",
                      isActive ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted")}>
                    <Icon className="h-5 w-5 shrink-0" /><span>{t(item.titleKey)}</span>
                  </button>
                );
              })}
            </nav>
            {/* Version button in mobile */}
            <div className="border-t p-4 mt-auto">
              <button
                onClick={() => { setChangelogOpen(true); setShowChangelogBadge(false); setMobileOpen(false); }}
                className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <Info className="h-4 w-4" />
                <span>v{CURRENT_VERSION}</span>
                {showChangelogBadge && (
                  <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
                )}
              </button>
            </div>
          </DrawerContent>
        </Drawer>
      )}

      {/* Main content */}
      <main className={cn("min-h-screen transition-all duration-300", !isMobile && (sidebarOpen ? "lg:pl-64" : "lg:pl-20"))} style={topBannerOffset ? { paddingTop: topBannerOffset } : undefined}>
        <header className={cn("sticky z-30 flex h-14 md:h-16 items-center gap-4 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60")} style={{ top: topBannerOffset || "0" }}>
          <Button variant="ghost" size="icon" className={cn(!isMobile && "hidden")} onClick={() => setMobileOpen(true)} aria-label={t("nav.openMenu", "Open menu")}>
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
              <TenantSwitcher />
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                <LogOut className="mr-2 h-4 w-4" /> {t("settings.signOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <div className="p-3 md:p-4 lg:p-6">{children}</div>
        <OnboardingGuide />

        {/* Floating Support Button */}
        <SupportWidget userEmail={user?.email} />
      </main>

      <ChangelogDialog open={changelogOpen} onOpenChange={(open) => { setChangelogOpen(open); if (!open) setShowChangelogBadge(false); }} />
    </div>
  );
}
