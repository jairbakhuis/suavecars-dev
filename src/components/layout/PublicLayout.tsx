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

interface PublicLayoutProps {
  children: ReactNode;
}

export function PublicLayout({ children }: PublicLayoutProps) {
  const isMobile = useIsMobile();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showLoader, setShowLoader] = useState(true);
  const { data: settings = [], isLoading } = useBusinessSettings();

  useEffect(() => {
    if (!isLoading) {
      // Small delay for smooth transition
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
          <p className="text-sm text-muted-foreground tracking-wide">Loading...</p>
        </div>
      </div>
    );
  }

  const getSetting = (key: string, defaultValue: string = "") => 
    settings.find((s) => s.key === key)?.value || defaultValue;

  const businessName = getSetting("business_name", "GD Carrental");
  const businessPhone = getSetting("business_phone", "+31 6 1234 5678");
  const businessEmail = getSetting("business_email", "info@gdcarrental.com");
  const businessAddress = getSetting("business_address", "Amsterdam, Netherlands");
  const logoUrl = getSetting("website_logo_url");
  const weekdayHours = getSetting("opening_hours_weekdays", "08:00 - 20:00");
  const saturdayHours = getSetting("opening_hours_saturday", "09:00 - 18:00");
  const sundayHours = getSetting("opening_hours_sunday", "10:00 - 16:00");

  const navLinks = [
    { to: "/vehicles", label: "Vehicles" },
    { to: "/manage-reservation", label: "Find Reservation" },
    { to: "/terms", label: "Terms" },
  ];

  const LogoComponent = () => (
    <Link to="/" className="flex items-center gap-3 group">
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
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="md:hidden"
                  >
                    <Menu className="h-6 w-6" />
                    <span className="sr-only">Open menu</span>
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
                              style={{ 
                                background: `hsl(var(--dynamic-primary, var(--primary)))`
                              }}
                            >
                              <Car className="h-5 w-5 text-white" />
                            </div>
                            <span className="text-xl font-bold">{businessName}</span>
                          </>
                        )}
                      </DrawerTitle>
                      <DrawerClose asChild>
                        <Button variant="ghost" size="icon">
                          <X className="h-5 w-5" />
                        </Button>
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
                    <div className="border-t my-4" />
                    {businessPhone && (
                      <a
                        href={`tel:${businessPhone.replace(/\s/g, '')}`}
                        className="flex items-center gap-4 py-4 px-4 text-lg hover:bg-muted rounded-xl transition-colors"
                      >
                        <div 
                          className="h-12 w-12 rounded-full flex items-center justify-center"
                          style={{ 
                            backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
                            color: `hsl(var(--dynamic-accent, var(--accent)))`
                          }}
                        >
                          <Phone className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="font-medium">{businessPhone}</div>
                          <div className="text-sm text-muted-foreground">Call us</div>
                        </div>
                      </a>
                    )}
                    {businessEmail && (
                      <a
                        href={`mailto:${businessEmail}`}
                        className="flex items-center gap-4 py-4 px-4 text-lg hover:bg-muted rounded-xl transition-colors"
                      >
                        <div 
                          className="h-12 w-12 rounded-full flex items-center justify-center"
                          style={{ 
                            backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
                            color: `hsl(var(--dynamic-accent, var(--accent)))`
                          }}
                        >
                          <Mail className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="font-medium">{businessEmail}</div>
                          <div className="text-sm text-muted-foreground">Email us</div>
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
        <main className="flex-1">
          {children}
        </main>

        {/* Footer - Bold & Modern */}
        <footer 
          className="relative overflow-hidden"
          style={{ 
            backgroundColor: `hsl(var(--dynamic-primary, var(--primary)))`
          }}
        >

          <div className="container relative py-12 md:py-16 lg:py-20 px-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 md:gap-8">
              {/* Brand */}
              <div className="lg:col-span-1 space-y-6">
                <Link to="/" className="flex items-center gap-3">
                  {logoUrl ? (
                    <img 
                      src={logoUrl} 
                      alt={businessName}
                      className="h-12 w-auto max-w-[200px] object-contain"
                    />
                  ) : (
                    <>
                      <div 
                        className="flex h-12 w-12 items-center justify-center rounded-xl"
                        style={{ 
                          backgroundColor: `hsl(var(--dynamic-accent, var(--accent)))`,
                          color: `hsl(var(--dynamic-accent-foreground, var(--accent-foreground)))`
                        }}
                      >
                        <Car className="h-6 w-6" />
                      </div>
                      <span 
                        className="text-2xl font-bold"
                        style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
                      >
                        {businessName}
                      </span>
                    </>
                  )}
                </Link>
                <p 
                  className="text-base leading-relaxed"
                  style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}
                >
                  Premium car rental services with a curated selection of vehicles for every journey.
                </p>
              </div>

              {/* Quick Links */}
              <div className="space-y-4">
                <h3 
                  className="font-bold text-lg"
                  style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
                >
                  Quick Links
                </h3>
                <ul className="space-y-3">
                  {[
                    { to: "/vehicles", label: "Browse Vehicles" },
                    { to: "/terms", label: "Terms & Conditions" },
                  ].map((link) => (
                    <li key={link.to}>
                      <Link 
                        to={link.to} 
                        className="text-base transition-colors hover:opacity-100 flex items-center gap-2"
                        style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Contact */}
              <div className="space-y-4">
                <h3 
                  className="font-bold text-lg"
                  style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
                >
                  Contact
                </h3>
                <ul className="space-y-3">
                  {businessPhone && (
                    <li>
                      <a 
                        href={`tel:${businessPhone.replace(/\s/g, '')}`} 
                        className="flex items-center gap-3 text-base transition-colors hover:opacity-100"
                        style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}
                      >
                        <Phone className="h-5 w-5" />
                        {businessPhone}
                      </a>
                    </li>
                  )}
                  {businessEmail && (
                    <li>
                      <a 
                        href={`mailto:${businessEmail}`} 
                        className="flex items-center gap-3 text-base transition-colors hover:opacity-100"
                        style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}
                      >
                        <Mail className="h-5 w-5" />
                        {businessEmail}
                      </a>
                    </li>
                  )}
                  {businessAddress && (
                    <li 
                      className="flex items-start gap-3 text-base"
                      style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}
                    >
                      <MapPin className="h-5 w-5 mt-0.5 shrink-0" />
                      {businessAddress}
                    </li>
                  )}
                </ul>
              </div>

              {/* Hours */}
              <div className="space-y-4">
                <h3 
                  className="font-bold text-lg"
                  style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
                >
                  Hours
                </h3>
                <ul 
                  className="space-y-2 text-base"
                  style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.7)` }}
                >
                  <li className="flex justify-between max-w-[200px]">
                    <span>Mon - Fri</span>
                    <span className="font-medium">{weekdayHours}</span>
                  </li>
                  <li className="flex justify-between max-w-[200px]">
                    <span>Saturday</span>
                    <span className="font-medium">{saturdayHours}</span>
                  </li>
                  <li className="flex justify-between max-w-[200px]">
                    <span>Sunday</span>
                    <span className="font-medium">{sundayHours}</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Bottom bar */}
            <div 
              className="mt-12 pt-8 border-t text-center"
              style={{ 
                borderColor: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.15)`,
                color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.5)`
              }}
            >
              <p className="text-sm">
                © {new Date().getFullYear()} {businessName}. All rights reserved.
              </p>
            </div>
          </div>
        </footer>
      </div>
    </DynamicTheme>
  );
}
