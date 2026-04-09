import { useTranslation } from "react-i18next";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { BookingSearchForm } from "@/components/booking/BookingSearchForm";
import { Car, Shield, Clock, MapPin, CheckCircle, Users, Fuel, Key, Award, Star, ThumbsUp, Zap, Heart, Phone, Headphones, CreditCard, BadgeCheck, Sparkles, ArrowRight, ChevronRight, Building2 } from "lucide-react";
import { Link } from "react-router-dom";
import { usePublicCarModels } from "@/hooks/use-public-data";
import { useCurrency } from "@/hooks/use-currency";
import { useBusinessSettings } from "@/hooks/use-settings";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTenant } from "@/contexts/TenantContext";
import { useBasePath } from "@/hooks/use-base-path";

// Icon mapping for AI-generated features
const iconMap: Record<string, React.ElementType> = {
  Car, Shield, Clock, MapPin, CheckCircle, Users, Fuel, Key, Award, Star, 
  ThumbsUp, Zap, Heart, Phone, Headphones, CreditCard, BadgeCheck, Sparkles
};

interface Feature {
  title: string;
  description: string;
  icon: string;
}

// Default features - will be translated at render time
const defaultFeatureKeys = [
  { titleKey: "settings.defaultFeatures.premiumFleet", descKey: "settings.defaultFeatures.premiumFleetDesc", icon: "Car" },
  { titleKey: "settings.defaultFeatures.fullInsurance", descKey: "settings.defaultFeatures.fullInsuranceDesc", icon: "Shield" },
  { titleKey: "settings.defaultFeatures.support247", descKey: "settings.defaultFeatures.support247Desc", icon: "Clock" },
  { titleKey: "settings.defaultFeatures.flexibleLocations", descKey: "settings.defaultFeatures.flexibleLocationsDesc", icon: "MapPin" },
  { titleKey: "settings.defaultFeatures.easyBooking", descKey: "settings.defaultFeatures.easyBookingDesc", icon: "CheckCircle" },
  { titleKey: "settings.defaultFeatures.noHiddenFees", descKey: "settings.defaultFeatures.noHiddenFeesDesc", icon: "Fuel" },
];

export default function Home() {
  const { t } = useTranslation();
  const { data: carModels, isLoading } = usePublicCarModels();
  const { format: formatPrice } = useCurrency();
  const { data: settings = [] } = useBusinessSettings();
  const { tenantSlug, tenantName } = useTenant();
  const basePath = useBasePath();

  const getSetting = (key: string, defaultValue: string = "") => 
    settings.find((s) => s.key === key)?.value || defaultValue;

  const businessName = tenantName || getSetting("business_name", "Car Rental");
  const heroEyebrow = getSetting("hero_eyebrow") || t("public.heroEyebrow", "Premium Car Rental Experience");
  const heroTitle = getSetting("hero_title") || t("public.heroTitle");
  const heroTitleHighlight = getSetting("hero_title_highlight") || t("public.heroTitleHighlight");
  const heroSubtitle = getSetting("hero_subtitle");
  const aiTagline = getSetting("ai_generated_tagline");
  const heroBackgroundImage = getSetting("hero_background_image");
  const aiFeaturesRaw = getSetting("ai_generated_features");
  const aiFeatures: Feature[] = aiFeaturesRaw ? JSON.parse(aiFeaturesRaw) : [];
  const displayFeatures: Feature[] = aiFeatures.length > 0 
    ? aiFeatures 
    : defaultFeatureKeys.map(f => ({ title: t(f.titleKey), description: t(f.descKey), icon: f.icon }));

  // Get first 3 car models for the fleet preview
  const featuredModels = carModels?.slice(0, 3) || [];

  return (
    <PublicLayout>
      {/* Hero Section - Bold & Dynamic */}
      <section className="relative overflow-hidden">
        {/* Background - image or solid color */}
        {heroBackgroundImage ? (
          <>
            <div className="absolute inset-0">
              <img src={heroBackgroundImage} alt="" className="w-full h-full object-cover" />
            </div>
            <div className="absolute inset-0 bg-black/50" />
          </>
        ) : (
          <div 
            className="absolute inset-0"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-primary, var(--primary)))`
            }}
          />
        )}

        <div className="container relative py-20 md:py-32 lg:py-40">
          <div className="max-w-4xl mx-auto text-center">
            {/* Eyebrow text */}
            <div 
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium mb-6 animate-fade-in"
              style={{ 
                backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.2)`,
                color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))`
              }}
            >
              <Sparkles className="h-4 w-4" />
              <span>{heroEyebrow}</span>
            </div>

            {/* Main headline */}
            <h1 
              className="text-4xl md:text-6xl lg:text-7xl font-extrabold tracking-tight mb-6 leading-[1.1]"
              style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
            >
              {heroTitle}{" "}
              <span 
                className="relative inline-block"
                style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
              >
                {heroTitleHighlight}
                <svg className="absolute -bottom-2 left-0 w-full" viewBox="0 0 200 12" fill="none">
                  <path 
                    d="M2 10C40 4 80 2 100 2C120 2 160 4 198 10" 
                    stroke="currentColor" 
                    strokeWidth="3" 
                    strokeLinecap="round"
                    className="opacity-50"
                  />
                </svg>
              </span>
            </h1>

            {/* Subtitle */}
            <p 
              className="text-lg md:text-xl lg:text-2xl mb-10 max-w-2xl mx-auto font-light"
              style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)) / 0.85)` }}
            >
              {heroSubtitle || aiTagline || t("public.heroSubtitle")}
            </p>

            {/* Search Form Card */}
            <div 
              className="relative p-2 rounded-2xl shadow-2xl"
              style={{ backgroundColor: `hsl(var(--dynamic-background, var(--background)))` }}
            >
              <BookingSearchForm variant="hero" />
            </div>
          </div>
        </div>

        {/* Bottom wave decoration */}
        <div className="absolute bottom-0 left-0 right-0 h-16 md:h-24">
          <svg 
            viewBox="0 0 1440 100" 
            fill="none" 
            className="absolute bottom-0 w-full h-full"
            preserveAspectRatio="none"
          >
            <path 
              d="M0 50C360 100 720 0 1080 50C1260 75 1380 75 1440 60V100H0V50Z" 
              fill={`hsl(var(--dynamic-background, var(--background)))`}
            />
          </svg>
        </div>
      </section>

      {/* Fleet Section - Card Grid */}
      <section className="py-20 md:py-28">
        <div className="container">
          {/* Section header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div>
              <Badge 
                className="mb-4"
                style={{ 
                  backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
                  color: `hsl(var(--dynamic-accent, var(--accent)))`
                }}
              >
              {t("layout.ourFleet")}
              </Badge>
              <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold">
                {t("public.fleetTitle")}
              </h2>
            </div>
            <Button 
              asChild 
              variant="ghost" 
              className="self-start md:self-auto group"
              style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
            >
              <Link to={`${basePath}/vehicles`} className="flex items-center gap-2">
                {t("public.viewAllVehicles")}
                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </Button>
          </div>
          
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="animate-pulse rounded-2xl overflow-hidden border">
                  <div className="aspect-[16/10] bg-muted" />
                  <div className="p-6 space-y-4">
                    <div className="h-6 bg-muted rounded w-3/4" />
                    <div className="h-4 bg-muted rounded w-1/2" />
                    <div className="h-10 bg-muted rounded w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : featuredModels.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {featuredModels.map((model, index) => (
                <FeaturedCarCard 
                  key={model.id} 
                  carModel={model} 
                  formatPrice={formatPrice}
                  featured={index === 0}
                  basePath={basePath}
                />
              ))}
            </div>
          ) : (
            <div className="text-center py-16 text-muted-foreground">
              <Car className="h-16 w-16 mx-auto mb-4 opacity-30" />
              <p className="text-lg">{t("public.noVehicles")}</p>
            </div>
          )}
        </div>
      </section>

      {/* How It Works - Bold Steps */}
      <section 
        className="py-20 md:py-28 relative overflow-hidden"
        style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
      >
        <div className="container relative">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge 
              className="mb-4"
              style={{ 
                backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
                color: `hsl(var(--dynamic-accent, var(--accent)))`
              }}
            >
              {t("layout.simpleProcess")}
            </Badge>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
              {t("public.howItWorks")}
            </h2>
            <p className="text-lg text-muted-foreground">
              {t("public.howItWorksDescription")}
            </p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12 max-w-5xl mx-auto">
            <StepCard
              number={1}
              title={t("public.step1Title")}
              description={t("public.step1Description")}
              icon={<MapPin className="h-6 w-6" />}
            />
            <StepCard
              number={2}
              title={t("public.step2Title")}
              description={t("public.step2Description")}
              icon={<Car className="h-6 w-6" />}
            />
            <StepCard
              number={3}
              title={t("public.step3Title")}
              description={t("public.step3Description")}
              icon={<Key className="h-6 w-6" />}
            />
          </div>
        </div>
      </section>

      {/* Why Choose Us - Feature Grid */}
      <section className="py-20 md:py-28">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge 
              className="mb-4"
              style={{ 
                backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
                color: `hsl(var(--dynamic-accent, var(--accent)))`
              }}
            >
              {t("layout.whyUs")}
            </Badge>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
              {t("public.whyChooseUs", { name: businessName })}
            </h2>
            <p className="text-lg text-muted-foreground">
              {t("public.whyChooseUsDescription")}
            </p>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {displayFeatures.map((feature, index) => (
              <FeatureCard
                key={index}
                icon={iconMap[feature.icon] || Star}
                title={feature.title}
                description={feature.description}
                index={index}
              />
            ))}
          </div>
        </div>
      </section>

      {/* About Us Section */}
      {getSetting("about_us_enabled") === "true" && getSetting("about_us_text") && (
        <section 
          className="py-20 md:py-28"
          style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
        >
          <div className="container">
            <div className="max-w-6xl mx-auto">
              <div className="text-center mb-12">
                <Badge 
                  className="mb-4"
                  style={{ 
                    backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
                    color: `hsl(var(--dynamic-accent, var(--accent)))`
                  }}
                >
                  {getSetting("about_us_title") || "About Us"}
                </Badge>
                <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold">
                  {getSetting("about_us_title") || "About Us"}
                </h2>
              </div>
              <div className={`grid gap-10 items-center ${getSetting("about_us_image") ? "md:grid-cols-2" : "max-w-3xl mx-auto"}`}>
                {getSetting("about_us_image") && (
                  <div className="rounded-2xl overflow-hidden shadow-lg">
                    <img
                      src={getSetting("about_us_image")}
                      alt={getSetting("about_us_title") || "About Us"}
                      className="w-full h-auto object-cover aspect-[4/3]"
                    />
                  </div>
                )}
                <div className="space-y-4">
                  <p className="text-lg text-muted-foreground leading-relaxed whitespace-pre-line">
                    {getSetting("about_us_text")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
      {getSetting("google_review_link") && (
        <section className="py-16 md:py-20">
          <div className="container">
            <div 
              className="max-w-3xl mx-auto text-center rounded-2xl p-10 md:p-14 border"
              style={{ 
                backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
                borderColor: `hsl(var(--dynamic-border, var(--border)))`,
              }}
            >
              <div className="inline-flex items-center justify-center h-16 w-16 rounded-full mb-6" style={{ backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)` }}>
                <Star className="h-8 w-8" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }} />
              </div>
              <h2 className="text-2xl md:text-3xl font-bold mb-3">
                {t("public.reviewTitle", "What Our Customers Say")}
              </h2>
              <p className="text-muted-foreground text-lg mb-8">
                {t("public.reviewDescription", "We value your feedback! Check out our reviews or share your experience with us.")}
              </p>
              <a
                href={getSetting("google_review_link")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-8 py-4 rounded-full font-semibold text-lg shadow-lg hover:shadow-xl hover:scale-105 transition-all"
                style={{ 
                  backgroundColor: `hsl(var(--dynamic-primary, var(--primary)))`,
                  color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))`
                }}
              >
                <Star className="h-5 w-5" />
                {t("public.leaveReview", "Leave Us a Review")}
              </a>
            </div>
          </div>
        </section>
      )}

      {/* CTA Section - Bold Banner */}
      <section className="py-20 md:py-28 relative overflow-hidden">
        <div 
          className="absolute inset-0"
          style={{ 
            backgroundColor: `hsl(var(--dynamic-primary, var(--primary)))`
          }}
        />

        <div className="container relative text-center">
          <div className="max-w-3xl mx-auto">
            <h2 
              className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6"
              style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
            >
              {t("public.ctaTitle")}
            </h2>
            <p 
              className="text-lg md:text-xl mb-10 opacity-90"
              style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}
            >
              {t("public.ctaDescription")}
            </p>
            <Button 
              asChild 
              size="lg" 
              className="text-lg px-8 py-6 rounded-full font-semibold shadow-lg hover:shadow-xl hover:scale-105 transition-all"
              style={{ 
                backgroundColor: `hsl(var(--dynamic-background, var(--background)))`,
                color: `hsl(var(--dynamic-primary, var(--primary)))`
              }}
            >
              <Link to={`${basePath}/vehicles`} className="flex items-center gap-2">
                {t("public.browseVehicles")}
                <ChevronRight className="h-5 w-5" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

function FeaturedCarCard({ 
  carModel, 
  formatPrice,
  featured = false,
  basePath = "",
}: { 
  carModel: {
    id: string;
    brand: string;
    model: string;
    category: string | null;
    daily_rate: number;
    image_url: string | null;
    seats: number | null;
    transmission: string | null;
    fuel_type: string | null;
  };
  formatPrice: (amount: number) => string;
  featured?: boolean;
  basePath?: string;
}) {
  const { t } = useTranslation();
  
  return (
    <Link 
      to={`${basePath}/vehicles/${carModel.id}`}
      className={`group relative rounded-2xl overflow-hidden border transition-all duration-300 hover:shadow-2xl hover:-translate-y-2 ${
        featured ? 'md:row-span-1' : ''
      }`}
      style={{ 
        backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
        borderColor: `hsl(var(--dynamic-border, var(--border)))`,
      }}
    >
      {/* Image */}
      <div 
        className="aspect-[16/10] relative overflow-hidden"
        style={{ backgroundColor: `hsl(var(--dynamic-muted, var(--muted)))` }}
      >
        {carModel.image_url ? (
          <img 
            src={carModel.image_url} 
            alt={`${carModel.brand} ${carModel.model}`}
            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Car className="h-20 w-20 text-muted-foreground/20" />
          </div>
        )}
        
        {/* Category badge */}
        {carModel.category && (
          <Badge 
            className="absolute top-4 left-4"
            style={{ 
              backgroundColor: `hsl(var(--dynamic-primary, var(--primary)))`,
              color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))`
            }}
          >
            {carModel.category}
          </Badge>
        )}

        {/* Price tag */}
        <div 
          className="absolute bottom-4 right-4 px-4 py-2 rounded-full font-bold backdrop-blur-sm"
          style={{ 
            backgroundColor: `hsl(var(--dynamic-background, var(--background)) / 0.95)`,
            color: `hsl(var(--dynamic-accent, var(--accent)))`
          }}
        >
          {formatPrice(carModel.daily_rate)}
          <span className="text-sm font-normal opacity-70">{t("layout.perDayShort")}</span>
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        <h3 className="text-xl font-bold mb-2 group-hover:text-[hsl(var(--dynamic-accent,var(--accent)))] transition-colors">
          {carModel.brand} {carModel.model}
        </h3>
        
        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
          {carModel.transmission && (
            <span className="capitalize flex items-center gap-1">
              <Settings2Icon className="h-4 w-4" />
              {carModel.transmission}
            </span>
          )}
          {carModel.seats && (
            <span className="flex items-center gap-1">
              <Users className="h-4 w-4" />
              {carModel.seats} {t("layout.seats")}
            </span>
          )}
          {carModel.fuel_type && (
            <span className="flex items-center gap-1 capitalize">
              <Fuel className="h-4 w-4" />
              {carModel.fuel_type}
            </span>
          )}
        </div>

        {/* View details indicator */}
        <div 
          className="mt-4 pt-4 border-t flex items-center justify-between"
          style={{ borderColor: `hsl(var(--dynamic-border, var(--border)))` }}
        >
          <span className="font-medium" style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}>
            {t("public.viewDetails")}
          </span>
          <ArrowRight 
            className="h-5 w-5 group-hover:translate-x-2 transition-transform"
            style={{ color: `hsl(var(--dynamic-accent, var(--accent)))` }}
          />
        </div>
      </div>
    </Link>
  );
}

function Settings2Icon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 7h-9" />
      <path d="M14 17H5" />
      <circle cx="17" cy="17" r="3" />
      <circle cx="7" cy="7" r="3" />
    </svg>
  );
}

function StepCard({
  number,
  title,
  description,
  icon,
}: {
  number: number;
  title: string;
  description: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="relative text-center group">
      {/* Connection line for desktop */}
      {number < 3 && (
        <div 
          className="hidden md:block absolute top-12 left-1/2 w-full h-0.5 opacity-20"
          style={{ backgroundColor: `hsl(var(--dynamic-accent, var(--accent)))` }}
        />
      )}
      
      {/* Step number with icon */}
      <div 
        className="relative inline-flex items-center justify-center h-24 w-24 rounded-2xl mb-6 shadow-lg group-hover:scale-110 transition-transform"
        style={{ 
          backgroundColor: `hsl(var(--dynamic-primary, var(--primary)))`
        }}
      >
        <div style={{ color: `hsl(var(--dynamic-primary-foreground, var(--primary-foreground)))` }}>
          {icon}
        </div>
        <span 
          className="absolute -top-2 -right-2 h-8 w-8 rounded-full flex items-center justify-center text-sm font-bold shadow"
          style={{ 
            backgroundColor: `hsl(var(--dynamic-background, var(--background)))`,
            color: `hsl(var(--dynamic-accent, var(--accent)))`
          }}
        >
          {number}
        </span>
      </div>
      
      <h3 className="font-bold text-xl mb-3">{title}</h3>
      <p className="text-muted-foreground leading-relaxed">{description}</p>
    </div>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  description,
  index,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  index: number;
}) {
  return (
    <div 
      className="group p-6 lg:p-8 rounded-2xl border transition-all duration-300 hover:shadow-xl hover:-translate-y-1"
      style={{ 
        backgroundColor: `hsl(var(--dynamic-card, var(--card)))`,
        borderColor: `hsl(var(--dynamic-border, var(--border)))`,
        animationDelay: `${index * 100}ms`
      }}
    >
      <div 
        className="inline-flex items-center justify-center h-14 w-14 rounded-xl mb-5 group-hover:scale-110 transition-transform"
        style={{ 
          backgroundColor: `hsl(var(--dynamic-accent, var(--accent)) / 0.1)`,
          color: `hsl(var(--dynamic-accent, var(--accent)))`
        }}
      >
        <Icon className="h-7 w-7" />
      </div>
      <h3 className="font-bold text-lg mb-2">{title}</h3>
      <p className="text-muted-foreground leading-relaxed">{description}</p>
    </div>
  );
}
