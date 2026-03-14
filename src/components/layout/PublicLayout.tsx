import { ReactNode, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Car, Phone, Mail, MapPin, Menu, X, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { useBusinessSettings } from "@/hooks/use-settings";
import { DynamicTheme } from "@/components/theme/DynamicTheme";
import { useTenant } from "@/contexts/TenantContext";
import { useTranslation } from "react-i18next";

import { CurrencySwitcher } from "@/components/public/CurrencySwitcher";
import { FloatingWhatsAppButton } from "@/components/public/FloatingWhatsAppButton";
import { useBasePath } from "@/hooks/use-base-path";

interface PublicLayoutProps {
  children: ReactNode;
}

export function PublicLayout({ children }: PublicLayoutProps) {
  const { t, i18n } = useTranslation();
  const isMobile = useIsMobile();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showLoader, setShowLoader] = useState(true);
  const { data: settings = [], isLoading } = useBusinessSettings();
  const { tenantSlug, tenantName } = useTenant();

  // Apply tenant's language setting from the database
  useEffect(() => {
    const langSetting = settings.find((s) => s.key === "website_language");
    if (langSetting?.value && langSetting.value !== i18n.language) {
      i18n.changeLanguage(langSetting.value);
    }
  }, [settings, i18n]);

  // Build tenant-scoped base path (empty on custom domains)
  const basePath = useBasePath();

  const getSetting = (key: string, defaultValue: string = "") => 
    settings.find((s) => s.key === key)?.value || defaultValue;

  const businessName = tenantName || getSetting("business_name", "Car Rental");

  // Dynamically set page title and meta description per tenant
  useEffect(() => {
    if (businessName) {
      document.title = businessName;
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) metaDesc.setAttribute("content", `${businessName} - Car Rental`);
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) ogTitle.setAttribute("content", businessName);
      const ogDesc = document.querySelector('meta[property="og:description"]');
      if (ogDesc) ogDesc.setAttribute("content", `${businessName} - Car Rental`);
      const twTitle = document.querySelector('meta[name="twitter:title"]');
      if (twTitle) twTitle.setAttribute("content", businessName);
      const twDesc = document.querySelector('meta[name="twitter:description"]');
      if (twDesc) twDesc.setAttribute("content", `${businessName} - Car Rental`);
    }
  }, [businessName]);

  useEffect(() => {
    if (!isLoading) {
      const timer = setTimeout(() => setShowLoader(false), 400);
      return () => clearTimeout(timer);
    }
  }, [isLoading]);

  if (showLoader) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background transition-opacity duration-300">
        <div className="flex flex-col items-center gap-6 animate-fade-in">
          <div className="relative">
            <div className="h-12 w-12 rounded-full border-4 border-muted border-t-primary animate-spin" />
          </div>
          <p className="text-sm text-muted-foreground tracking-wide">{t("common.loading")}</p>
        </div>
      </div>
    );
  }

  const businessPhone = getSetting("whatsapp_number", "");
  const businessEmail = getSetting("business_email", "");
  const businessAddress = getSetting("business_address", "");
  const logoUrl = getSetting("website_logo_url");
  const weekdayHours = getSetting("opening_hours_weekdays", "08:00 - 20:00");
  const saturdayHours = getSetting("opening_hours_saturday", "09:00 - 18:00");
  const sundayHours = getSetting("opening_hours_sunday", "10:00 - 16:00");
  const footerTagline = getSetting("footer_tagline");
  const footerCopyright = getSetting("footer_copyright");

  const socialFacebook = getSetting("social_facebook");
  const socialInstagram = getSetting("social_instagram");
  const socialTiktok = getSetting("social_tiktok");
  const socialGoogleMaps = getSetting("social_google_maps");
  const socialLinkedin = getSetting("social_linkedin");
  const hasSocials = socialFacebook || socialInstagram || socialTiktok || socialGoogleMaps || socialLinkedin;

  const navLinks = [
    { to: `${basePath}/vehicles`, label: t("layout.vehicles") },
    { to: `${basePath}/manage-reservation`, label: t("layout.findReservation") },
    { to: `${basePath}/terms`, label: t("layout.terms") },
  ];

  const LogoComponent = () => (
    <Link to={basePath || "/"} className="flex items-center gap-3 group">
      {logoUrl ? (
        <img 
          src={logoUrl} 
          alt={businessName}
          className="h-10 md:h-12 w-auto max-w-[200px] object-contain"
        />
      ) : (
        <>
          <div 
            className="flex h-10 w-10 md:h-11 md:w-11 items-center justify-center rounded-xl transition-transform group-hover:scale-105"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-primary, var(--primary)))`
            }}
          >
            <Car className="h-5 w-5 md:h-6 md:w-6 text-white" />
          </div>
          <span 
            className="text-xl md:text-2xl font-bold tracking-tight"
            style={{ color: `hsl(var(--dynamic-foreground, var(--foreground)))` }}
          >
            {businessName}
          </span>
        </>
      )}
    </Link>
  );

  return (
    <DynamicTheme>
      <div
        className="min-h-screen flex flex-col"
        style={{
          backgroundColor: `hsl(var(--dynamic-background, var(--background)))`,
          color: `hsl(var(--dynamic-foreground, var(--foreground)))`,
        }}
      >
        {/* Header */}
        <header 
          className="sticky top-0 z-50 w-full backdrop-blur-lg border-b"
          style={{
            backgroundColor: `hsl(var(--dynamic-background, var(--background)) / 0.95)`,
            borderColor: `hsl(var(--dynamic-border, var(--border)))`,
          }}
        >
          <div className="container flex h-16 md:h-20 items-center justify-between px-4">
            <LogoComponent />
            
            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-8">
              {navLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="text-sm font-medium transition-colors hover:opacity-70"
                  style={{ color: `hsl(var(--dynamic-foreground, var(--foreground)))` }}
                >
                  {link.label}
                </Link>
              ))}
              
              <CurrencySwitcher />

              {businessPhone && (
                <a 
                  href={`tel:${businessPhone.replace(/\s/g, '')}`}
                  className="flex items-center gap-2 px-4 py-2 rounded-full font-medium transition-all hover:scale-105"
                  style={{ 
                    backgroundColor: `hsl(var(--dynamic-accent, var(--accent)))`,
                    color: `hsl(var(--dynamic-accent-foreground, var(--accent-foreground)))`
                  }}
                >
                  <Phone className="h-4 w-4" />
                  <span>{businessPhone}</span>
                </a>
              )}
            </nav>

            {/* Mobile Menu */}
            {isMobile && (
              <Drawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                <DrawerTrigger asChild>
                  <Button variant="ghost" size="icon" className="md:hidden">
                    <Menu className="h-6 w-6" />
                    <span className="sr-only">{t("layout.openMenu")}</span>
                  </Button>
                </DrawerTrigger>
                <DrawerContent className="max-h-[85vh]">
                  <DrawerHeader className="border-b pb-4">
                    <div className="flex items-center justify-between">
                      <DrawerTitle className="flex items-center gap-3">
                        {logoUrl ? (
                          <img src={logoUrl} alt={businessName} className="h-10 w-auto" />
                        ) : (
                          <>
                            <div 
                              className="flex h-10 w-10 items-center justify-center rounded-xl"
                              style={{ background: `hsl(var(--dynamic-primary, var(--primary)))` }}
                            >
                              <Car className="h-5 w-5 text-white" />
                            </div>
                            <span className="text-xl font-bold">{businessName}</span>
                          </>
                        )}
                      </DrawerTitle>
                      <DrawerClose asChild>
                        <Button variant="ghost" size="icon"><X className="h-5 w-5" /></Button>
                      </DrawerClose>
                    </div>
                  </DrawerHeader>
                  <nav className="flex flex-col p-6 gap-2">
                    {navLinks.map((link) => (
                      <Link
                        key={link.to}
                        to={link.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center justify-between py-4 px-4 text-lg font-medium hover:bg-muted rounded-xl transition-colors"
                      >
                        {link.label}
                        <ArrowUpRight className="h-5 w-5 opacity-50" />
                      </Link>
                    ))}
                    <div className="flex items-center justify-between py-4 px-4">
                      <span className="text-sm text-muted-foreground">Currency</span>
                      <CurrencySwitcher />
                    </div>
                    <div className="border-t my-4" />
                    {businessPhone && (
                      <a href={`tel:${businessPhone.replace(/\s/g, '')}`}
                        className="flex items-center gap-4 py-4 px-4 text-lg hover:bg-muted rounded-xl transition-colors">
                        <div className="h-12 w-12 rounded-full flex items-center justify-center"
                          style={{ backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`, color: `hsl(var(--dynamic-accent, var(--accent)))` }}>
                          <Phone className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="font-medium">{businessPhone}</div>
                          <div className="text-sm text-muted-foreground">{t("layout.callUs")}</div>
                        </div>
                      </a>
                    )}
                    {businessEmail && (
                      <a href={`mailto:${businessEmail}`}
                        className="flex items-center gap-4 py-4 px-4 text-lg hover:bg-muted rounded-xl transition-colors">
                        <div className="h-12 w-12 rounded-full flex items-center justify-center"
                          style={{ backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`, color: `hsl(var(--dynamic-accent, var(--accent)))` }}>
                          <Mail className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="font-medium">{businessEmail}</div>
                          <div className="text-sm text-muted-foreground">{t("layout.emailUs")}</div>
                        </div>
                      </a>
                    )}
                  </nav>
                </DrawerContent>
              </Drawer>
            )}
          </div>
        </header>

        {/* Main content */}
        <main className="flex-1">{children}</main>

        {/* Footer */}
        <footer className="relative overflow-hidden"
          style={{ backgroundColor: `hsl(var(--dynamic-primary, var(--primary)))` }}>
          <div className="container relative py-12 md:py-16 lg:py-20 px-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 md:gap-8">
              {/* Brand */}
              <div className="lg:col-span-1 space-y-6">
                <Link to={basePath || "/"} className="flex items-center gap-3">
                  {logoUrl ? (
                    <img src={logoUrl} alt={businessName} className="h-12 w-auto max-w-[200px] object-contain mix-blend-screen brightness-0 invert" />
                  ) : (
                    <>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl"
                        style={{ backgroundColor: `hsl(var(--dynamic-accent, var(--accent)))`, color: `hsl(var(--dynamic-accent-foreground, var(--accent-foreground)))` }}>
                        <Car className="h-6 w-6" />
                      </div>
                      <span className="text-2xl font-bold"
                        style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}>
                        {businessName}
                      </span>
                    </>
                  )}
                </Link>
                <p className="text-base leading-relaxed"
                  style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}>
                  {footerTagline || t("layout.footerDescription")}
                </p>
                {hasSocials && (
                  <div className="flex items-center gap-3 pt-2">
                    {socialFacebook && (
                      <a href={socialFacebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook"
                        className="flex h-9 w-9 items-center justify-center rounded-full transition-opacity hover:opacity-80"
                        style={{ backgroundColor: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.15)` }}>
                        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}>
                          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                        </svg>
                      </a>
                    )}
                    {socialInstagram && (
                      <a href={socialInstagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram"
                        className="flex h-9 w-9 items-center justify-center rounded-full transition-opacity hover:opacity-80"
                        style={{ backgroundColor: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.15)` }}>
                        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}>
                          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/>
                        </svg>
                      </a>
                    )}
                    {socialTiktok && (
                      <a href={socialTiktok} target="_blank" rel="noopener noreferrer" aria-label="TikTok"
                        className="flex h-9 w-9 items-center justify-center rounded-full transition-opacity hover:opacity-80"
                        style={{ backgroundColor: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.15)` }}>
                        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}>
                          <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>
                        </svg>
                      </a>
                    )}
                    {socialLinkedin && (
                      <a href={socialLinkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn"
                        className="flex h-9 w-9 items-center justify-center rounded-full transition-opacity hover:opacity-80"
                        style={{ backgroundColor: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.15)` }}>
                        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}>
                          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
                        </svg>
                      </a>
                    )}
                    {socialGoogleMaps && (
                      <a href={socialGoogleMaps} target="_blank" rel="noopener noreferrer" aria-label="Google Maps"
                        className="flex h-9 w-9 items-center justify-center rounded-full transition-opacity hover:opacity-80"
                        style={{ backgroundColor: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.15)` }}>
                        <MapPin className="h-4 w-4" style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }} />
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Quick Links */}
              <div className="space-y-4">
                <h3 className="font-bold text-lg"
                  style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}>
                  {t("layout.quickLinks")}
                </h3>
                <ul className="space-y-3">
                  {[
                    { to: `${basePath}/vehicles`, label: t("layout.browseVehicles") },
                    { to: `${basePath}/terms`, label: t("layout.termsAndConditions") },
                  ].map((link) => (
                    <li key={link.to}>
                      <Link to={link.to} className="text-base transition-colors hover:opacity-100 flex items-center gap-2"
                        style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Contact */}
              <div className="space-y-4">
                <h3 className="font-bold text-lg"
                  style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}>
                  {t("layout.contact")}
                </h3>
                <ul className="space-y-3">
                  {businessPhone && (
                    <li>
                      <a href={`tel:${businessPhone.replace(/\s/g, '')}`}
                        className="flex items-center gap-3 text-base transition-colors hover:opacity-100"
                        style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}>
                        <Phone className="h-5 w-5" />{businessPhone}
                      </a>
                    </li>
                  )}
                  {businessEmail && (
                    <li>
                      <a href={`mailto:${businessEmail}`}
                        className="flex items-center gap-3 text-base transition-colors hover:opacity-100"
                        style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}>
                        <Mail className="h-5 w-5" />{businessEmail}
                      </a>
                    </li>
                  )}
                  {businessAddress && (
                    <li className="flex items-start gap-3 text-base"
                      style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}>
                      <MapPin className="h-5 w-5 mt-0.5 shrink-0" />{businessAddress}
                    </li>
                  )}
                </ul>
              </div>

              {/* Hours */}
              <div className="space-y-4">
                <h3 className="font-bold text-lg"
                  style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}>
                  {t("layout.hours")}
                </h3>
                <ul className="space-y-2 text-base"
                  style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}>
                  <li className="flex justify-between max-w-[200px]">
                    <span>{t("layout.monFri")}</span><span className="font-medium">{weekdayHours}</span>
                  </li>
                  <li className="flex justify-between max-w-[200px]">
                    <span>{t("layout.saturday")}</span><span className="font-medium">{saturdayHours}</span>
                  </li>
                  <li className="flex justify-between max-w-[200px]">
                    <span>{t("layout.sunday")}</span><span className="font-medium">{sundayHours}</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-12 pt-8 border-t text-center"
              style={{ borderColor: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.15)`, color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.5)` }}>
              <p className="text-sm">{footerCopyright || `© ${new Date().getFullYear()} ${businessName}. ${t("layout.allRightsReserved")}`}</p>
            </div>
          </div>
        </footer>
      </div>
      <FloatingWhatsAppButton settings={settings} />
    </DynamicTheme>
  );
}
